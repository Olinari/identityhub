import { Controller, type Control, type FieldValues, type Path } from 'react-hook-form';
import type { FieldControlProps } from './ui/field';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';

export interface FormSelectProps<T extends FieldValues, V extends string> {
  control: Control<T>;
  name: Path<T>;
  field: FieldControlProps;
  options: readonly V[];
  labels: Record<V, string>;
  disabled?: boolean;
}

export function FormSelect<T extends FieldValues, V extends string>({
  control,
  name,
  field,
  options,
  labels,
  disabled,
}: FormSelectProps<T, V>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field: controller }) => (
        <Select value={controller.value} onValueChange={controller.onChange} disabled={disabled}>
          <SelectTrigger ref={controller.ref} onBlur={controller.onBlur} {...field}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {options.map((value) => (
              <SelectItem key={value} value={value}>
                {labels[value]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    />
  );
}
