import { useSuspenseQuery } from '@tanstack/react-query';
import { KeyRound } from 'lucide-react';
import { EmptyState } from '@/components/ui/empty-state';
import { apiKeysQueries } from '../api';
import { ApiKeyRow } from './api-key-row';

export function ApiKeyList() {
  const { data: apiKeys } = useSuspenseQuery(apiKeysQueries.list());

  if (apiKeys.length === 0) {
    return (
      <EmptyState
        icon={<KeyRound />}
        title="No API keys yet"
        description="Create a key to let a scanner or a CI pipeline report findings through the REST API."
      />
    );
  }

  return (
    <ul className="flex flex-col divide-y" aria-label="API keys">
      {apiKeys.map((apiKey) => (
        <ApiKeyRow key={apiKey.id} apiKey={apiKey} />
      ))}
    </ul>
  );
}
