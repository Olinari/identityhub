import type { MockAgent } from 'undici';
import type { BlogPost } from '../../src/integrations/blog/blog-source';

const html = { headers: { 'content-type': 'text/html' } };

function post(slug: string, publishedAt: string, title = `Post ${slug}`): BlogPost {
  return { url: `https://blog.example/blog/${slug}`, title, publishedAt, text: 'Article body. '.repeat(40) };
}

/** The blog at the network boundary, so the real fetcher and HTML parser run. */
export class FakeBlog {
  /** Newest first. */
  posts: BlogPost[] = [
    post('rotating-machine-credentials', '2026-05-30T08:00:00.000Z', 'Rotating machine credentials without downtime'),
  ];
  down = false;
  fetches = 0;

  constructor(agent: MockAgent) {
    const pool = agent.get('https://blog.example');
    pool.intercept({ method: () => true, path: () => this.down }).replyWithError(new Error('connection refused')).persist();
    pool
      .intercept({ method: 'GET', path: () => true })
      .reply(({ path }) => ({ ...this.page(path), responseOptions: html }))
      .persist();
  }

  get post(): BlogPost {
    return this.posts[0]!;
  }

  publish(slug: string, publishedAt: string): BlogPost {
    const published = post(slug, publishedAt);
    this.posts = [published, ...this.posts];
    return published;
  }

  private page(path: string): { statusCode: number; data: string } {
    if (path === '/blog') {
      this.fetches += 1;
      return { statusCode: 200, data: this.posts.map((p) => `<a href="${p.url}">${p.title}</a>`).join('\n') };
    }
    const found = this.posts.find((p) => new URL(p.url).pathname === path);
    if (!found) return { statusCode: 404, data: '<h1>Not found</h1>' };
    const structured = { '@type': 'BlogPosting', headline: found.title, datePublished: found.publishedAt };
    return {
      statusCode: 200,
      data: `<html><head><script type="application/ld+json">${JSON.stringify(structured)}</script></head>
        <body><article><h1>${found.title}</h1><p>${found.text}</p></article></body></html>`,
    };
  }
}
