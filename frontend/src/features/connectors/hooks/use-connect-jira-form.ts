import { zodResolver } from '@hookform/resolvers/zod';
import { connectJiraSchema } from '@identityhub/contract';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { applyServerError } from '@/lib/apply-server-error';
import { useConnect } from '../api';

interface ConnectJiraFormValues {
  siteUrl: string;
  email: string;
  apiToken: string;
}

export function useConnectJiraForm(defaults?: { siteUrl: string; email: string }) {
  const connect = useConnect('jira');
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<ConnectJiraFormValues>({
    resolver: zodResolver(connectJiraSchema),
    defaultValues: { siteUrl: defaults?.siteUrl ?? '', email: defaults?.email ?? '', apiToken: '' },
  });

  const onSubmit = form.handleSubmit((values) => {
    setFormError(null);
    connect.mutate(connectJiraSchema.parse(values), {
      onSuccess: () => toast.success('Jira connected'),
      onError: (error) => setFormError(applyServerError(error, form.setError, ['siteUrl', 'email', 'apiToken'])),
    });
  });

  return { form, formError, onSubmit, pending: connect.isPending };
}
