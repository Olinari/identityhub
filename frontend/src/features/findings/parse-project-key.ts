import { projectKeySchema } from '@identityhub/contract';

export function parseProjectKey(value: string | null): string | null {
  const parsed = projectKeySchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
