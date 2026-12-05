import * as cheerio from 'cheerio';

export interface BlogPost {
  url: string;
  title: string;
  publishedAt: string | null;
  text: string;
}

export interface BlogSource {
  /** Newest first. */
  fetchRecentPosts(): Promise<BlogPost[]>;
}

export function createBlogSource(blogUrl: string): BlogSource {
  return { fetchRecentPosts: () => fetchRecentPosts(blogUrl) };
}

export class BlogError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BlogError';
  }
}

/** Also the most posts one check can catch up on. */
const CANDIDATES = 6;
/** Shorter than this, the article text wasn't found: the layout has probably changed. */
const MIN_TEXT = 200;
const USER_AGENT = 'identityhub-blog-digest/0.1';
const MAX_REDIRECTS = 3;
const MAX_PAGE_BYTES = 2 * 1024 * 1024;

type Fetch = typeof fetch;

/**
 * The blog has no RSS feed, and a featured post can be pinned above newer ones, so the first few posts are
 * opened and ordered by date. Undated posts are dropped, unless none has a date.
 */
export async function fetchRecentPosts(blogUrl: string, fetchImpl: Fetch = fetch): Promise<BlogPost[]> {
  const indexHtml = await fetchHtml(blogUrl, fetchImpl);
  const links = extractPostLinks(indexHtml, blogUrl).slice(0, CANDIDATES);
  if (links.length === 0) {
    throw new BlogError(`No blog posts were found at ${blogUrl}. The page layout may have changed.`);
  }

  const posts: BlogPost[] = [];
  for (const settled of await Promise.allSettled(
    links.map(async (url) => parsePost(await fetchHtml(url, fetchImpl), url)),
  )) {
    if (settled.status === 'fulfilled') posts.push(settled.value);
  }
  if (posts.length === 0) {
    throw new BlogError(`Found ${links.length} post links at ${blogUrl} but could not read any of them.`);
  }

  const ordered = newestFirst(posts);
  if (ordered[0]!.text.length < MIN_TEXT) {
    throw new BlogError(`Could not find the article text in ${ordered[0]!.url}. The page layout may have changed.`);
  }
  return ordered.filter((post) => post.text.length >= MIN_TEXT);
}

/** Someone else's server: redirects stay on the same host, the page size is capped, every request times out. */
async function fetchHtml(url: string, fetchImpl: Fetch): Promise<string> {
  const host = new URL(url).host;
  let current = url;
  for (let redirects = 0; ; redirects++) {
    let response: Response;
    try {
      response = await fetchImpl(current, {
        headers: { 'user-agent': USER_AGENT, accept: 'text/html' },
        redirect: 'manual',
        signal: AbortSignal.timeout(20_000),
      });
    } catch {
      throw new BlogError(`Could not reach ${url}.`);
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      const next = location ? new URL(location, current) : null;
      if (!next || next.protocol !== 'https:' || next.host !== host || redirects >= MAX_REDIRECTS) {
        throw new BlogError(`${url} redirected somewhere the digest won't follow.`);
      }
      current = next.toString();
      continue;
    }
    if (!response.ok) {
      throw new BlogError(`${url} answered with HTTP ${response.status}.`);
    }
    try {
      return await readCapped(response, url);
    } catch (error) {
      if (error instanceof BlogError) throw error;
      throw new BlogError(`${url} stopped answering partway through the page.`);
    }
  }
}

async function readCapped(response: Response, url: string): Promise<string> {
  if (!response.body) return '';
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.byteLength;
    if (size > MAX_PAGE_BYTES) {
      throw new BlogError(`${url} is larger than the digest reads (${MAX_PAGE_BYTES / 1024 / 1024} MB).`);
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

export function extractPostLinks(indexHtml: string, blogUrl: string): string[] {
  const $ = cheerio.load(indexHtml);
  const index = new URL(blogUrl);
  const prefix = index.pathname.replace(/\/+$/, '') + '/';
  const seen = new Set<string>();

  $('a[href]').each((_, element) => {
    let url: URL;
    try {
      url = new URL($(element).attr('href')!, index);
    } catch {
      return;
    }
    // Same site and scheme only, and exactly one path segment below the index: /blog/<slug>.
    const slug = url.pathname.startsWith(prefix) ? url.pathname.slice(prefix.length).replace(/\/+$/, '') : '';
    if (url.origin !== index.origin || !slug || slug.includes('/')) return;
    seen.add(`${url.origin}${url.pathname.replace(/\/+$/, '')}`);
  });
  return [...seen];
}

/** Prefers the page's structured data, falls back to its markup. */
export function parsePost(html: string, url: string): BlogPost {
  const $ = cheerio.load(html);

  let title: string | undefined;
  let publishedAt: string | null = null;
  $('script[type="application/ld+json"]').each((_, element) => {
    let data: unknown;
    try {
      data = JSON.parse($(element).text());
    } catch {
      return; // Malformed structured data is ignored; the markup fallbacks below still apply.
    }
    for (const node of structuredDataNodes(data)) {
      if (![node['@type']].flat().some((type) => typeof type === 'string' && ARTICLE_TYPES.has(type))) continue;
      if (typeof node.headline === 'string') title ??= node.headline;
      if (typeof node.datePublished === 'string' && !Number.isNaN(Date.parse(node.datePublished))) {
        publishedAt ??= new Date(node.datePublished).toISOString();
      }
    }
  });
  title ||= $('meta[property="og:title"]').attr('content') || $('h1').first().text() || $('title').text();

  const body = $('.w-richtext').first().length ? $('.w-richtext').first() : $('article').first();
  body.find('script, style, noscript, iframe').remove();
  const paragraphs = body
    .find('h1, h2, h3, h4, p, li, blockquote, pre')
    .map((_, element) => $(element).text().replace(/\s+/g, ' ').trim())
    .get()
    .filter((line) => line.length > 0);

  return {
    url,
    title: (title ?? '').replace(/\s+/g, ' ').trim() || url,
    publishedAt,
    text: paragraphs.join('\n\n'),
  };
}

const ARTICLE_TYPES = new Set(['BlogPosting', 'Article', 'NewsArticle']);

/** A JSON-LD block may be a single object, an array of them, or a `@graph`. */
function structuredDataNodes(data: unknown): Record<string, unknown>[] {
  if (Array.isArray(data)) return data.flatMap(structuredDataNodes);
  if (data === null || typeof data !== 'object') return [];
  const node = data as Record<string, unknown>;
  return [node, ...structuredDataNodes(node['@graph'])];
}

export function newestFirst(posts: BlogPost[]): BlogPost[] {
  const dated = posts.filter((post) => post.publishedAt !== null);
  if (dated.length === 0) return posts;
  return dated.sort((a, b) => b.publishedAt!.localeCompare(a.publishedAt!));
}
