import { LockKeyhole } from 'lucide-react';
import type { ReactNode } from 'react';

export function CredentialStorageNote({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 text-xs text-muted-foreground">
      <LockKeyhole className="mt-px size-3.5 shrink-0" aria-hidden="true" />
      {children}
    </p>
  );
}
