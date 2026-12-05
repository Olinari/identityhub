import type { PersonDto, ProjectDto } from '@identityhub/contract';
import { queryOptions } from '@tanstack/react-query';
import { api } from '@/lib/api';

/** Every key starts with 'jira', so the connectors feature can drop it all when the connection changes. */
export const jiraKeys = {
  all: ['jira'] as const,
  projects: (query: string) => ['jira', 'projects', query] as const,
  people: (projectKey: string, query: string) => ['jira', 'people', projectKey, query] as const,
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
  people: (projectKey: string, query: string) => {
    const normalized = query.trim().toLowerCase();
    return queryOptions({
      queryKey: jiraKeys.people(projectKey, normalized),
      queryFn: async ({ signal }) => {
        const search = normalized === '' ? '' : `?query=${encodeURIComponent(normalized)}`;
        const path = `/api/jira/projects/${encodeURIComponent(projectKey)}/people${search}`;
        return (await api<{ people: PersonDto[] }>(path, { signal })).people;
      },
      staleTime: 60_000,
    });
  },
};
