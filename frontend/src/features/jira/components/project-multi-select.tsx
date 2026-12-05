import { Plus } from 'lucide-react';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ProjectSearchList } from './project-search-list';
import { SelectedProjectBadges } from './selected-project-badges';

export interface ProjectMultiSelectProps {
  id?: string;
  value: readonly string[];
  onChange: (projectKeys: string[]) => void;
  /** The button is then named "<label> <its own text>". */
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: true;
}

export function ProjectMultiSelect({
  id,
  value,
  onChange,
  'aria-labelledby': labelledBy,
  ...aria
}: ProjectMultiSelectProps) {
  const [open, setOpen] = useState(false);
  const actionId = useId();

  function toggle(projectKey: string) {
    onChange(value.includes(projectKey) ? value.filter((key) => key !== projectKey) : [...value, projectKey]);
  }

  return (
    <div className="flex flex-col gap-2">
      <SelectedProjectBadges projectKeys={value} onRemove={toggle} />
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            variant="outline"
            size="sm"
            className="self-start"
            aria-expanded={open}
            aria-labelledby={labelledBy ? `${labelledBy} ${actionId}` : undefined}
            {...aria}
          >
            <Plus aria-hidden="true" />
            <span id={actionId}>{value.length === 0 ? 'Choose projects' : 'Add another project'}</span>
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-80">
          <ProjectSearchList selectedKeys={value} onSelect={(project) => toggle(project.key)} />
        </PopoverContent>
      </Popover>
    </div>
  );
}
