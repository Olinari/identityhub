import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { AppProviders, createAppQueryClient } from '@/app/app-providers';
import { AppRoutes } from '@/app/app-routes';

/** Renders the real app (providers, routes, pages) at a path, with a fresh cache. */
export function renderApp(path: string = '/') {
  const client = createAppQueryClient({ retry: false });
  const user = userEvent.setup();
  const view = render(
    <MemoryRouter initialEntries={[path]}>
      <AppProviders client={client}>
        <AppRoutes />
      </AppProviders>
    </MemoryRouter>,
  );
  return { ...view, user, client };
}
