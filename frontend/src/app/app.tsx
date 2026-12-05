import { useState } from 'react';
import { BrowserRouter } from 'react-router';
import { AppProviders, createAppQueryClient } from './app-providers';
import { AppRoutes } from './app-routes';

export function App() {
  const [client] = useState(() => createAppQueryClient());

  return (
    <BrowserRouter>
      <AppProviders client={client}>
        <AppRoutes />
      </AppProviders>
    </BrowserRouter>
  );
}
