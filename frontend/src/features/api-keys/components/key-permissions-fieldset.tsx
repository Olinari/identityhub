import { useFormContext } from 'react-hook-form';
import type { ApiKeyFormValues } from '../hooks/use-create-api-key-form';

export function KeyPermissionsFieldset() {
  const { register } = useFormContext<ApiKeyFormValues>();

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1.5 text-sm font-medium">What this key can do</legend>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" {...register('canCreate')} />
        <span>Create tickets</span>
      </label>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" {...register('canRead')} />
        <span>
          Look up tickets
          <span className="block text-xs text-muted-foreground">
            Read a ticket back by its id, with its current status in Jira.
          </span>
        </span>
      </label>
    </fieldset>
  );
}
