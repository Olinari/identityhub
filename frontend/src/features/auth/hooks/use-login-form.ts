import { zodResolver } from '@hookform/resolvers/zod';
import { loginSchema } from '@identityhub/contract';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { applyServerError } from '@/lib/apply-server-error';
import { useLogin } from '../api';

interface LoginFormValues {
  email: string;
  password: string;
}

export function useLoginForm() {
  const login = useLogin();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = form.handleSubmit((values) => {
    setFormError(null);
    login.mutate(loginSchema.parse(values), {
      onError: (error) => setFormError(applyServerError(error, form.setError, ['email', 'password'])),
    });
  });

  return { form, formError, onSubmit, pending: login.isPending };
}
