import type { ReactNode } from 'react';
import { Controller, useFormContext } from 'react-hook-form';
import { Field } from '@/components/ui/field';
import type { ApiKeyFormValues } from '../hooks/use-create-api-key-form';

/** Passed in by the page: project search belongs to the Jira feature. */
export type RenderProjectSelect = (props: {
  id: string;
  value: string[];
  onChange: (projectKeys: string[]) => void;
  'aria-labelledby': string;
  'aria-describedby': string | undefined;
  'aria-invalid': true | undefined;
}) => ReactNode;

export function AllowedProjectsField({ renderProjectSelect }: { renderProjectSelect: RenderProjectSelect }) {
  const { control, formState: { errors } } = useFormContext<ApiKeyFormValues>();

  return (
    <Field label="Allowed projects" error={errors.projects?.message}>
      {(field) => (
        <Controller
          control={control}
          name="projects"
          render={({ field: controller }) => (
            <>
              {renderProjectSelect({
                id: field.id,
                value: controller.value,
                onChange: controller.onChange,
                'aria-labelledby': field['aria-labelledby'],
                'aria-describedby': field['aria-describedby'],
                'aria-invalid': field['aria-invalid'],
              })}
            </>
          )}
        />
      )}
    </Field>
  );
}
