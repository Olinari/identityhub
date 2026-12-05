import type { PersonDto } from '@identityhub/contract';
import { ChevronsUpDown } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { PersonSearchList } from './person-search-list';

export interface PersonPickerProps {
  projectKey: string;
  value: PersonDto | null;
  onChange: (person: PersonDto | null) => void;
  disabled?: boolean;
}

export function PersonPicker({ projectKey, value, onChange, disabled = false }: PersonPickerProps) {
  const [open, setOpen] = useState(false);

  return (
    <Field label="Owner" note="optional" hint="Who should fix it. The Jira ticket is assigned to them.">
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
                <span className="truncate">{value.name}</span>
              ) : (
                <span className="text-muted-foreground">No owner</span>
              )}
              <ChevronsUpDown className="opacity-60" aria-hidden="true" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-72">
            <PersonSearchList
              projectKey={projectKey}
              selectedId={value?.accountId ?? null}
              onSelect={(person) => {
                onChange(person);
                setOpen(false);
              }}
            />
          </PopoverContent>
        </Popover>
      )}
    </Field>
  );
}
