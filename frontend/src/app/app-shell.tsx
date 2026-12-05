import type { SessionDto } from '@identityhub/contract';
import { Fingerprint } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { AccountControls } from './account-controls';
import { MainNav } from './main-nav';

export function AppShell({ session, children }: { session: SessionDto; children: ReactNode }) {
  return (
    <div className="min-h-screen">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-50 focus:rounded-md focus:bg-card focus:px-3 focus:py-2 focus:text-sm focus:shadow-md"
      >
        Skip to content
      </a>
      <header className="border-b bg-card">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 sm:gap-8">
          {/* On a phone the header keeps to one row: the name and the "Log out" text are for wider screens. */}
          <Link to="/" className="flex shrink-0 items-center gap-2 font-semibold">
            <Fingerprint className="size-5 text-primary" aria-hidden="true" />
            <span className="sr-only sm:not-sr-only">IdentityHub</span>
          </Link>
          <MainNav />
          <AccountControls session={session} />
        </div>
      </header>
      <main id="main" className="mx-auto min-w-0 max-w-6xl px-4 py-6">
        {children}
      </main>
    </div>
  );
}
