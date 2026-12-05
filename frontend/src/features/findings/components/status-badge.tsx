import type { JiraStatus, JiraStatusCategory } from '@identityhub/contract';
import { Circle, CircleCheck, CircleDot, CircleSlash, type LucideIcon } from 'lucide-react';
import { Badge, type BadgeProps } from '@/components/ui/badge';
import { cn } from '@/lib/cn';

const STYLES: Record<JiraStatusCategory, { variant: NonNullable<BadgeProps['variant']>; icon: LucideIcon }> = {
  todo: { variant: 'outline', icon: Circle },
  in_progress: { variant: 'info', icon: CircleDot },
  done: { variant: 'success', icon: CircleCheck },
  deleted: { variant: 'muted', icon: CircleSlash },
};

/** Each category has its own icon as well as its tint, so the difference never depends on colour alone. */
export function StatusBadge({ status }: { status: JiraStatus | null }) {
  if (!status) {
    return (
      <span className="text-muted-foreground">
        <span aria-hidden="true">—</span>
        <span className="sr-only">Not checked yet</span>
      </span>
    );
  }

  const { variant, icon: Icon } = STYLES[status.category];
  return (
    <Badge variant={variant} className="whitespace-nowrap">
      <Icon aria-hidden="true" />
      <span className={cn(status.category === 'deleted' && 'line-through')}>{status.name}</span>
    </Badge>
  );
}
