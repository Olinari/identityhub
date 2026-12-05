import type { DigestSettingsDto } from '@identityhub/contract';
import type { ReactNode } from 'react';
import { FormErrorAlert } from '@/components/form-error-alert';
import { PendingButton } from '@/components/pending-button';
import { useDigestSettingsForm } from '../hooks/use-digest-settings-form';
import { AutoFileToggle } from './auto-file-toggle';

/** Passed in by the page: project search belongs to the Jira feature. */
export type RenderProjectPicker = (props: {
  value: string | null;
  onChange: (projectKey: string) => void;
  error?: string;
}) => ReactNode;

export interface DigestSettingsFormProps {
  settings: DigestSettingsDto;
  renderProjectPicker: RenderProjectPicker;
  ready: boolean;
}

export function DigestSettingsForm({ settings, renderProjectPicker, ready }: DigestSettingsFormProps) {
  const form = useDigestSettingsForm(settings);

  return (
    <form onSubmit={form.save} className="flex flex-col gap-4" noValidate>
      <AutoFileToggle
        checked={form.enabled}
        disabled={!ready && !form.enabled}
        intervalHours={settings.intervalHours}
        onChange={form.setEnabled}
      />
      {renderProjectPicker({ value: form.projectKey, onChange: form.selectProject, error: form.projectError })}
      <FormErrorAlert message={form.formError} />
      <div>
        <PendingButton
          type="submit"
          size="sm"
          disabled={!form.changed || form.pending}
          pending={form.pending}
          pendingLabel="Saving…"
        >
          Save
        </PendingButton>
      </div>
    </form>
  );
}
