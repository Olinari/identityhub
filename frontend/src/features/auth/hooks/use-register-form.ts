import { zodResolver } from '@hookform/resolvers/zod';
import { registerSchema } from '@identityhub/contract';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { applyServerError } from '@/lib/apply-server-error';
import { useRegister } from '../api';

interface RegisterFormValues {
  email: string;
  password: string;
  workspaceName: string;
}

export function useRegisterForm() {
  const registerAccount = useRegister();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { email: '', password: '', workspaceName: '' },
  });

  const onSubmit = form.handleSubmit((values) => {
    setFormError(null);
    registerAccount.mutate(registerSchema.parse(values), {
      onError: (error) => setFormError(applyServerError(error, form.setError, ['email', 'password', 'workspaceName'])),
    });
  });

  return { form, formError, onSubmit, pending: registerAccount.isPending };
}
