import type { PersonDto } from '@identityhub/contract';
import { useSuspenseQuery } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import { useDeferredValue, useState } from 'react';
import { AsyncBoundary } from '@/components/async-boundary';
import { Command, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Skeleton } from '@/components/ui/skeleton';
import { apiErrorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { jiraQueries } from '../api';

export interface PersonSearchListProps {
  projectKey: string;
  selectedId: string | null;
  onSelect: (person: PersonDto | null) => void;
}

/** People who can be assigned tickets in the project. The input never suspends; only the results do. */
export function PersonSearchList({ projectKey, selectedId, onSelect }: PersonSearchListProps) {
  const [query, setQuery] = useState('');
  // The previous results stay on screen, dimmed, until the new ones are ready.
  const deferredQuery = useDeferredValue(query);
  const isStale = query !== deferredQuery;

  return (
    <Command shouldFilter={false}>
      <CommandInput value={query} onValueChange={setQuery} placeholder="Search by name or email…" aria-label="Search people" />
      <CommandList aria-busy={isStale}>
        {selectedId ? (
          <CommandGroup>
            <CommandItem value="no-owner" onSelect={() => onSelect(null)}>
              No owner
            </CommandItem>
          </CommandGroup>
        ) : null}
        <AsyncBoundary
          resetKeys={[deferredQuery]}
          fallback={<PeopleSkeleton />}
          errorFallback={({ error }) => (
            <p role="alert" className="px-3 py-3 text-sm text-destructive">
              {apiErrorMessage(error, "Couldn't search people in Jira.")}
            </p>
          )}
        >
          <div className={cn('transition-opacity', isStale && 'opacity-60')}>
            <PersonResults projectKey={projectKey} query={deferredQuery} selectedId={selectedId} onSelect={onSelect} />
          </div>
        </AsyncBoundary>
      </CommandList>
    </Command>
  );
}

function PersonResults({ projectKey, query, selectedId, onSelect }: PersonSearchListProps & { query: string }) {
  const { data: people } = useSuspenseQuery(jiraQueries.people(projectKey, query));

  if (people.length === 0) {
    return (
      <p className="px-3 py-4 text-center text-sm text-muted-foreground">
        {query.trim() === '' ? 'Type a name or email to find people.' : 'No one who can be assigned here matches.'}
      </p>
    );
  }
  return (
    <CommandGroup heading="People">
      {people.map((person) => {
        const selected = person.accountId === selectedId;
        return (
          <CommandItem key={person.accountId} value={person.accountId} onSelect={() => onSelect(person)}>
            <Check className={cn(selected ? 'opacity-100' : 'opacity-0')} aria-hidden="true" />
            <span className="truncate">{person.name}</span>
            {selected ? <span className="sr-only">(selected)</span> : null}
          </CommandItem>
        );
      })}
    </CommandGroup>
  );
}

function PeopleSkeleton() {
  return (
    <div className="flex flex-col gap-2 p-2" role="status">
      <span className="sr-only">Loading people…</span>
      <Skeleton className="h-7 w-full" />
      <Skeleton className="h-7 w-5/6" />
    </div>
  );
}
