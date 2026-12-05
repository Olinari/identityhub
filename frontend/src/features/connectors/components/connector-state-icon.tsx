import { CircleCheck, CircleX, TriangleAlert } from 'lucide-react';
import type { ConnectorState } from '../connector-state';

export function ConnectorStateIcon({ state }: { state: ConnectorState }) {
  if (state === 'not connected') return <CircleX className="size-4 shrink-0 text-destructive" aria-hidden="true" />;
  if (state === 'needs reconnecting') return <TriangleAlert className="size-4 shrink-0" aria-hidden="true" />;
  return <CircleCheck className="size-4 shrink-0 text-success" aria-hidden="true" />;
}
