import { useSuspenseQuery } from '@tanstack/react-query';
import { Sparkles } from 'lucide-react';
import { connectorQueries } from '../api';
import { ConnectAnthropicForm } from './connect-anthropic-form';
import { ConnectorCard } from './connector-card';

export function AnthropicConnectorCard() {
  const { data: connection } = useSuspenseQuery(connectorQueries.one('anthropic'));

  return (
    <ConnectorCard
      provider="anthropic"
      name="Anthropic"
      icon={<Sparkles className="size-4 text-primary" aria-hidden="true" />}
      description="Writes the blog digest's summaries, with this workspace's own API key."
      connection={connection}
      details={(anthropic) => (
        <>
          <dt className="text-muted-foreground">API key</dt>
          <dd className="font-mono">sk-ant-…{anthropic.keyHint}</dd>
        </>
      )}
      renderForm={({ reconnecting }) => (
        <ConnectAnthropicForm submitLabel={reconnecting ? 'Reconnect Anthropic' : undefined} />
      )}
      invalidHint="The API key was probably revoked or deleted. Enter a new key to reconnect."
      disconnectDescription="The stored API key is deleted. The blog digest stops filing new posts until you connect again. Tickets already filed are not affected."
    />
  );
}
