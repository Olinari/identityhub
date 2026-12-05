import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { useCreateApiKeyDialog } from '../hooks/use-create-api-key-dialog';
import type { RenderProjectSelect } from './allowed-projects-field';
import { CreateApiKeyForm } from './create-api-key-form';
import { NewKeyReveal } from './new-key-reveal';

export interface CreateApiKeyDialogProps {
  renderProjectSelect: RenderProjectSelect;
}

export function CreateApiKeyDialog({ renderProjectSelect }: CreateApiKeyDialogProps) {
  const { open, created, form, doneRef, onOpenChange } = useCreateApiKeyDialog();
  const close = () => onOpenChange(false);

  return (
    <>
      <Button size="sm" onClick={() => onOpenChange(true)}>
        <Plus aria-hidden="true" />
        Create API key
      </Button>
      {/* One dialog for both steps, so focus returns to the button above whichever step it closes from. */}
      <Dialog
        open={open}
        onOpenChange={onOpenChange}
        dismissible={!form.pending}
        // The key is shown only once: a stray click outside must not make it disappear.
        closeOnBackdrop={!created}
        title={created ? 'API key created' : 'Create API key'}
        description={
          created
            ? "Store it in your scanner or pipeline's secret store."
            : 'A key lets an external system create and look up tickets through the REST API. Give it only what it needs.'
        }
        footer={
          created ? (
            <Button ref={doneRef} onClick={close}>
              I've copied the key
            </Button>
          ) : undefined
        }
      >
        {created ? (
          <NewKeyReveal created={created} />
        ) : (
          <CreateApiKeyForm state={form} onCancel={close} renderProjectSelect={renderProjectSelect} />
        )}
      </Dialog>
    </>
  );
}
