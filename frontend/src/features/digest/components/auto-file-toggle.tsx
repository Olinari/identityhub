import type { DigestSettingsDto } from '@identityhub/contract';

export interface AutoFileToggleProps {
  checked: boolean;
  /** Can't be turned on while a connector is missing; can always be turned off. */
  disabled: boolean;
  intervalHours: DigestSettingsDto['intervalHours'];
  onChange: (checked: boolean) => void;
}

function describeSchedule(intervalHours: DigestSettingsDto['intervalHours']): string {
  if (!intervalHours) return 'The blog is checked when you click Check now. Each post is filed once.';
  return `The blog is checked every ${intervalHours === 1 ? 'hour' : `${intervalHours} hours`}. Each post is filed once.`;
}

export function AutoFileToggle({ checked, disabled, intervalHours, onChange }: AutoFileToggleProps) {
  return (
    <label className="flex items-start gap-2 text-sm">
      <input
        type="checkbox"
        className="mt-1"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span>
        File new posts automatically
        <span className="block text-xs text-muted-foreground">{describeSchedule(intervalHours)}</span>
      </span>
    </label>
  );
}
