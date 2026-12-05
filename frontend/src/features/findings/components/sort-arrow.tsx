import { cn } from '@/lib/cn';

export function SortArrow({ ascending }: { ascending: boolean }) {
  return (
    <svg
      viewBox="0 0 10 10"
      fill="currentColor"
      className={cn('size-2.5', ascending && 'rotate-180')}
      aria-hidden="true"
      focusable="false"
    >
      <path d="M1 2.5h8L5 8.5z" />
    </svg>
  );
}
