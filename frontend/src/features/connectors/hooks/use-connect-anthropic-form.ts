import { zodResolver } from '@hookform/resolvers/zod';
import { connectAnthropicSchema } from '@identityhub/contract';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { applyServerError } from '@/lib/apply-server-error';
import { useConnect } from '../api';

export function useConnectAnthropicForm() {
  const connect = useConnect('anthropic');
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<{ apiKey: string }>({
    resolver: zodResolver(connectAnthropicSchema),
    defaultValues: { apiKey: '' },
  });

  const onSubmit = form.handleSubmit((values) => {
    setFormError(null);
    connect.mutate(connectAnthropicSchema.parse(values), {
      onSuccess: () => toast.success('Anthropic connected'),
      onError: (error) => setFormError(applyServerError(error, form.setError, ['apiKey'])),
    });
  });

  return { form, formError, onSubmit, pending: connect.isPending };
}
