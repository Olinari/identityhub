import { useSuspenseQuery } from '@tanstack/react-query';
import { CommandGroup } from '@/components/ui/command';
import { jiraQueries } from '../api';
import type { OnSelectProject } from '../project-choice';
import { ProjectItem } from './project-item';
import { TypedKeyItem } from './typed-key-item';

export interface ProjectResultsProps {
  query: string;
  typedKey: string | null;
  selectedKeys: readonly string[];
  onSelect: OnSelectProject;
}

export function ProjectResults({ query, typedKey, selectedKeys, onSelect }: ProjectResultsProps) {
  const { data: projects } = useSuspenseQuery(jiraQueries.projects(query));
  const typedKeyIsListed = typedKey !== null && projects.some((project) => project.key === typedKey);

  return (
    <>
      {projects.length > 0 ? (
        <CommandGroup heading="Projects">
          {projects.map((project) => (
            <ProjectItem
              key={project.id}
              project={project}
              selected={selectedKeys.includes(project.key)}
              onSelect={onSelect}
            />
          ))}
        </CommandGroup>
      ) : (
        <p className="px-3 py-4 text-center text-sm text-muted-foreground">
          {query.trim() === ''
            ? 'No projects found. Check that your Jira account can see at least one project.'
            : 'No project matches.'}
        </p>
      )}
      {typedKey && !typedKeyIsListed ? <TypedKeyItem projectKey={typedKey} onSelect={onSelect} /> : null}
    </>
  );
}
