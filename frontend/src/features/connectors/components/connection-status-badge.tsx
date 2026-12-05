import { CircleCheck, TriangleAlert } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

export function ConnectionStatusBadge({ active }: { active: boolean }) {
  if (active) {
    return (
      <Badge variant="success">
        <CircleCheck aria-hidden="true" />
        Connected
      </Badge>
    );
  }
  return (
    <Badge variant="warning">
      <TriangleAlert aria-hidden="true" />
      Needs reconnecting
    </Badge>
  );
}
