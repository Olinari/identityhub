import { projectKeySchema } from '@identityhub/contract';
import { useDeferredValue, useState } from 'react';

export function useProjectSearch() {
  const [query, setQuery] = useState('');
  // The previous results stay on screen, dimmed, until the new ones are ready.
  const deferredQuery = useDeferredValue(query);
  const parsed = projectKeySchema.safeParse(deferredQuery);

  return {
    query,
    setQuery,
    deferredQuery,
    isStale: query !== deferredQuery,
    // A typed key can be used even when the search can't find it.
    typedKey: parsed.success ? parsed.data : null,
  };
}
