import { Ban, Clock, TimerOff } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { STALE_AFTER_DAYS, type ApiKeyStatus } from '../api-key-status';

export function ApiKeyStatusBadge({ status }: { status: ApiKeyStatus }) {
  if (status === 'revoked') {
    return (
      <Badge variant="destructive">
        <Ban aria-hidden="true" />
        Revoked
      </Badge>
    );
  }
  if (status === 'expired') {
    return (
      <Badge variant="destructive">
        <TimerOff aria-hidden="true" />
        Expired
      </Badge>
    );
  }
  if (status === 'stale') {
    return (
      <Badge variant="warning">
        <Clock aria-hidden="true" />
        Not used in {STALE_AFTER_DAYS} days
      </Badge>
    );
  }
  return null;
}
