import { useId } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import type { ApiKeyFormValues } from '../hooks/use-create-api-key-form';
import { AllowedProjectsField, type RenderProjectSelect } from './allowed-projects-field';

export function ProjectScopeFieldset({ renderProjectSelect }: { renderProjectSelect: RenderProjectSelect }) {
  const { register, control } = useFormContext<ApiKeyFormValues>();
  const scope = useWatch({ control, name: 'scope' });
  const selectedLabelId = useId();
  const allLabelId = useId();
  const scopeHintId = useId();

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1.5 text-sm font-medium">Projects this key can use</legend>
      {/* Each radio is named by its visible text, not by its value. */}
      <label className="flex items-start gap-2 text-sm">
        <input
          type="radio"
          value="selected"
          className="mt-1"
          aria-labelledby={selectedLabelId}
          {...register('scope')}
        />
        <span id={selectedLabelId}>Only the projects I choose</span>
      </label>
      {scope === 'selected' ? (
        <div className="ml-6">
          <AllowedProjectsField renderProjectSelect={renderProjectSelect} />
        </div>
      ) : null}
      <label className="flex items-start gap-2 text-sm">
        <input
          type="radio"
          value="all"
          className="mt-1"
          aria-labelledby={allLabelId}
          aria-describedby={scopeHintId}
          {...register('scope')}
        />
        <span>
          <span id={allLabelId}>All projects</span>
          <span id={scopeHintId} className="block text-xs text-muted-foreground">
            Every project the connected Jira account can reach, including ones added later. If this key
            leaks, all of them are exposed.
          </span>
        </span>
      </label>
    </fieldset>
  );
}
