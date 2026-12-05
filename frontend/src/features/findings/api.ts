import type { CreateFindingInput, CreateFindingResponse, FindingListResponse } from '@identityhub/contract';
import { queryOptions, useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { FindingsView } from './findings-view';

export const findingsKeys = {
  all: ['findings'] as const,
  project: (projectKey: string) => ['findings', 'list', projectKey] as const,
  list: (projectKey: string, view: FindingsView) =>
    ['findings', 'list', projectKey, view.page, view.sort, view.order] as const,
};

function listPath(projectKey: string, view: FindingsView, refresh: boolean): string {
  const params = new URLSearchParams({
    projectKey,
    page: String(view.page),
    sort: view.sort,
    order: view.order,
  });
  if (refresh) params.set('refresh', 'true');
  return `/api/findings?${params.toString()}`;
}

export const findingsQueries = {
  list: (projectKey: string, view: FindingsView) =>
    queryOptions({
      queryKey: findingsKeys.list(projectKey, view),
      queryFn: ({ signal }) => api<FindingListResponse>(listPath(projectKey, view, false), { signal }),
    }),
};

export interface RefreshVariables {
  projectKey: string;
  view: FindingsView;
}

/** A mutation, not a refetch: the request differs (refresh=true), and a failure must leave the cached list untouched. */
export function useRefreshFindings() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ projectKey, view }: RefreshVariables) =>
      api<FindingListResponse>(listPath(projectKey, view, true)),
    onSuccess: (list, { projectKey, view }) => {
      client.setQueryData(findingsKeys.list(projectKey, view), list);
    },
  });
}

export interface CachedList {
  list: FindingListResponse;
  receivedAt: number;
}

export function findLatestCachedList(client: QueryClient, projectKey: string): CachedList | null {
  let latest: CachedList | null = null;
  for (const query of client.getQueryCache().findAll({ queryKey: findingsKeys.project(projectKey) })) {
    const list = query.state.data as FindingListResponse | undefined;
    if (list && (!latest || query.state.dataUpdatedAt > latest.receivedAt)) {
      latest = { list, receivedAt: query.state.dataUpdatedAt };
    }
  }
  return latest;
}

export interface CreateFindingVariables {
  input: CreateFindingInput;
  idempotencyKey: string;
}

export function useCreateFinding() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ input, idempotencyKey }: CreateFindingVariables) =>
      api<CreateFindingResponse>('/api/findings', {
        method: 'POST',
        body: input,
        headers: { 'Idempotency-Key': idempotencyKey },
      }),
    // Not optimistic or hand-edited: the row needs Jira's issue key, and where it lands depends on the sort order.
    onSuccess: (response) => {
      void client.invalidateQueries({ queryKey: findingsKeys.project(response.finding.projectKey) });
    },
  });
}
