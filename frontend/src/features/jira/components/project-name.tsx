import { useSuspenseQuery } from '@tanstack/react-query';
import { AsyncBoundary } from '@/components/async-boundary';
import { jiraQueries } from '../api';

export interface ProjectNameProps {
  projectKey: string;
  withKey?: boolean;
  keyOnly?: boolean;
}

/** The name is a nicety: while it loads or fails, the key is shown and nothing around it waits. */
export function ProjectName({ projectKey, withKey = false, keyOnly = false }: ProjectNameProps) {
  if (keyOnly) return <>{projectKey}</>;
  return (
    <AsyncBoundary resetKeys={[projectKey]} fallback={projectKey} errorFallback={() => projectKey}>
      <ResolvedName projectKey={projectKey} withKey={withKey} />
    </AsyncBoundary>
  );
}

function ResolvedName({ projectKey, withKey }: { projectKey: string; withKey: boolean }) {
  const { data: projects } = useSuspenseQuery(jiraQueries.projects(projectKey));
  const project = projects.find((candidate) => candidate.key === projectKey);
  if (!project) return <>{projectKey}</>;
  return <>{withKey ? `${project.key} – ${project.name}` : project.name}</>;
}
