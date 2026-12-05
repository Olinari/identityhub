import { SEVERITY_LABELS, type Severity } from '@identityhub/contract';
import { Badge, type BadgeProps } from '@/components/ui/badge';

const VARIANTS: Record<Severity, NonNullable<BadgeProps['variant']>> = {
  critical: 'destructive',
  high: 'warning',
  medium: 'outline',
  low: 'muted',
};

export function SeverityBadge({ severity }: { severity: Severity }) {
  return <Badge variant={VARIANTS[severity]}>{SEVERITY_LABELS[severity]}</Badge>;
}
