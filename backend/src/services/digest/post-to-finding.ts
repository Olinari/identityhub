import type { CreateFindingInput } from '@identityhub/contract';
import type { CreateFindingOptions } from '../findings/finding-service';
import type { BlogPost } from '../../integrations/blog/blog-source';
import type { Summary } from './summarize-post';

/** Jira's summary field holds 255 characters. */
const MAX_TITLE = 255;

/** Reserved: API callers can't use it in their own Idempotency-Key, so nobody else can claim a post's slot. */
export const DIGEST_IDEMPOTENCY_PREFIX = 'digest:';

export const digestIdempotencyKey = (post: BlogPost) => `${DIGEST_IDEMPOTENCY_PREFIX}${post.url}`;

export function postToFinding(
  post: BlogPost,
  summary: Summary,
  projectKey: string,
): { input: CreateFindingInput; options: CreateFindingOptions } {
  const facts: [string, string][] = [['Source', post.url]];
  if (post.publishedAt) facts.push(['Published', post.publishedAt.slice(0, 10)]);
  facts.push([
    'Summary',
    `Written by an AI model (${summary.model}) and not reviewed by a person. Read the source before acting on it.`,
  ]);
  return {
    input: {
      projectKey,
      title: post.title.length > MAX_TITLE ? `${post.title.slice(0, MAX_TITLE - 1)}…` : post.title,
      description: summary.text,
      identity: undefined,
      findingType: 'other',
      severity: 'low',
    },
    options: {
      source: 'digest',
      idempotencyKey: digestIdempotencyKey(post),
      extraFacts: facts,
      extraLabels: ['identityhub-blog-digest'],
    },
  };
}
