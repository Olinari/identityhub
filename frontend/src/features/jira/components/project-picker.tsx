import { ChevronsUpDown } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ProjectName } from './project-name';
import { ProjectSearchList } from './project-search-list';

export interface ProjectPickerProps {
  value: string | null;
  onChange: (projectKey: string) => void;
  disabled?: boolean;
  error?: string;
}

export function ProjectPicker({ value, onChange, disabled = false, error }: ProjectPickerProps) {
  const [open, setOpen] = useState(false);

  return (
    <Field label="Jira project" error={error} className="sm:max-w-md">
      {(control) => (
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button
              {...control}
              variant="outline"
              role="combobox"
              aria-expanded={open}
              aria-haspopup="listbox"
              disabled={disabled}
              className="w-full justify-between font-normal"
            >
              {value ? (
                <span className="truncate">
                  <ProjectName projectKey={value} withKey keyOnly={disabled} />
                </span>
              ) : (
                <span className="text-muted-foreground">Select a project</span>
              )}
              <ChevronsUpDown className="opacity-60" aria-hidden="true" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-72">
            <ProjectSearchList
              selectedKeys={value ? [value] : []}
              onSelect={(project) => {
                onChange(project.key);
                setOpen(false);
              }}
            />
          </PopoverContent>
        </Popover>
      )}
    </Field>
  );
}
