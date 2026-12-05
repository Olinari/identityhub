import { useEffect } from 'react';
import { useRefreshFindings } from '../api';
import type { FindingsView } from '../findings-view';

export function useRefreshTickets(projectKey: string, view: FindingsView) {
  const mutation = useRefreshFindings();
  const { reset } = mutation;

  // A Refresh's result or failure belongs to the list it was asked for.
  useEffect(() => {
    reset();
  }, [projectKey, view.page, view.sort, view.order, reset]);

  return {
    refresh: () => mutation.mutate({ projectKey, view }),
    isPending: mutation.isPending,
    isSuccess: mutation.isSuccess,
    isError: mutation.isError,
    data: mutation.data,
  };
}
