import { useFormContext } from 'react-hook-form';
import { FormSelect } from '@/components/form-select';
import { Field } from '@/components/ui/field';
import type { ApiKeyFormValues, Expiry } from '../hooks/use-create-api-key-form';

const EXPIRY_LABELS: Record<Expiry, string> = {
  '30': '30 days',
  '90': '90 days',
  '365': '1 year',
  never: 'Never (not recommended)',
};
const EXPIRIES = Object.keys(EXPIRY_LABELS) as Expiry[];

export function ExpiryField() {
  const { control } = useFormContext<ApiKeyFormValues>();

  return (
    <Field label="Expires after" hint="The key stops working on that day. Short-lived keys limit the damage of a leak.">
      {(field) => <FormSelect control={control} name="expiry" field={field} options={EXPIRIES} labels={EXPIRY_LABELS} />}
    </Field>
  );
}
