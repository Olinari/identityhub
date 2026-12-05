import { useEffect, useRef } from 'react';

/** Focuses the element whenever `trigger` changes to a truthy value. */
export function useFocusWhen<T extends HTMLElement>(trigger: unknown) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (trigger) ref.current?.focus();
  }, [trigger]);
  return ref;
}
