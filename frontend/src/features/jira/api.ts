import type { ProjectDto } from '@identityhub/contract';
import { queryOptions } from '@tanstack/react-query';
import { api } from '@/lib/api';

/** Every key starts with 'jira', so the connectors feature can drop it all when the connection changes. */
export const jiraKeys = {
  all: ['jira'] as const,
  projects: (query: string) => ['jira', 'projects', query] as const,
};

export const jiraQueries = {
  projects: (query: string) => {
    const normalized = query.trim().toLowerCase();
    return queryOptions({
      queryKey: jiraKeys.projects(normalized),
      queryFn: async ({ signal }) => {
        const search = normalized === '' ? '' : `?query=${encodeURIComponent(normalized)}`;
        const result = await api<{ projects: ProjectDto[] }>(`/api/jira/projects${search}`, { signal });
        return result.projects;
      },
      staleTime: 60_000,
    });
  },
};
