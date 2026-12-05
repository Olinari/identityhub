import { CornerDownLeft } from 'lucide-react';
import { CommandGroup, CommandItem } from '@/components/ui/command';
import type { OnSelectProject } from '../project-choice';

export function TypedKeyItem({ projectKey, onSelect }: { projectKey: string; onSelect: OnSelectProject }) {
  return (
    <CommandGroup heading="Not in the list?">
      <CommandItem value={`use-key-${projectKey}`} onSelect={() => onSelect({ key: projectKey })}>
        <CornerDownLeft aria-hidden="true" />
        <span>
          Use project key <span className="font-mono text-xs font-medium">{projectKey}</span>
        </span>
      </CommandItem>
    </CommandGroup>
  );
}
