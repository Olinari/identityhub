import { apiErrorMessage } from '@/lib/api';
import type { OnSelectProject } from '../project-choice';
import { TypedKeyItem } from './typed-key-item';

export interface ProjectSearchErrorProps {
  error: unknown;
  typedKey: string | null;
  onSelect: OnSelectProject;
}

export function ProjectSearchError({ error, typedKey, onSelect }: ProjectSearchErrorProps) {
  return (
    <>
      <p role="alert" className="px-3 py-3 text-sm text-destructive">
        {apiErrorMessage(error, "Couldn't search projects.")}
      </p>
      {typedKey ? <TypedKeyItem projectKey={typedKey} onSelect={onSelect} /> : null}
    </>
  );
}
