import { AsyncBoundary } from '@/components/async-boundary';
import { Command, CommandInput, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/cn';
import { useProjectSearch } from '../hooks/use-project-search';
import type { OnSelectProject } from '../project-choice';
import { ProjectResults } from './project-results';
import { ProjectResultsSkeleton } from './project-results-skeleton';
import { ProjectSearchError } from './project-search-error';

export interface ProjectSearchListProps {
  selectedKeys: readonly string[];
  onSelect: OnSelectProject;
}

/** The input never suspends; only the results below it do. */
export function ProjectSearchList({ selectedKeys, onSelect }: ProjectSearchListProps) {
  const { query, setQuery, deferredQuery, isStale, typedKey } = useProjectSearch();

  return (
    <Command shouldFilter={false}>
      <CommandInput value={query} onValueChange={setQuery} placeholder="Search by name or key…" aria-label="Search projects" />
      <CommandList aria-busy={isStale}>
        <AsyncBoundary
          resetKeys={[deferredQuery]}
          fallback={<ProjectResultsSkeleton />}
          errorFallback={({ error }) => <ProjectSearchError error={error} typedKey={typedKey} onSelect={onSelect} />}
        >
          <div className={cn('transition-opacity', isStale && 'opacity-60')}>
            <ProjectResults query={deferredQuery} typedKey={typedKey} selectedKeys={selectedKeys} onSelect={onSelect} />
          </div>
        </AsyncBoundary>
      </CommandList>
    </Command>
  );
}
