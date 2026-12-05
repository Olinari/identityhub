import { Toaster as Sonner, type ToasterProps } from 'sonner';

/** Toast region. Sonner renders it as an aria-live region, so toasts are announced. */
function Toaster(props: ToasterProps) {
  return (
    <Sonner
      theme="light"
      position="bottom-right"
      closeButton
      toastOptions={{
        classNames: {
          toast: 'border bg-card text-card-foreground shadow-md',
          description: 'text-muted-foreground',
        },
      }}
      {...props}
    />
  );
}

export { Toaster };
