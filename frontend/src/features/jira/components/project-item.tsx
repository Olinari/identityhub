import type { ProjectDto } from '@identityhub/contract';
import { Check } from 'lucide-react';
import { CommandItem } from '@/components/ui/command';
import { cn } from '@/lib/cn';
import type { OnSelectProject } from '../project-choice';

export interface ProjectItemProps {
  project: ProjectDto;
  selected: boolean;
  onSelect: OnSelectProject;
}

export function ProjectItem({ project, selected, onSelect }: ProjectItemProps) {
  return (
    <CommandItem value={project.key} onSelect={() => onSelect({ key: project.key, name: project.name })}>
      <Check className={cn(selected ? 'opacity-100' : 'opacity-0')} aria-hidden="true" />
      <span className="font-mono text-xs font-medium">{project.key}</span>
      <span className="truncate">{project.name}</span>
      {selected ? <span className="sr-only">(selected)</span> : null}
    </CommandItem>
  );
}
