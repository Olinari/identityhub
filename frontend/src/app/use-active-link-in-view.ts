import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router';

/** On a phone the nav scrolls sideways: keeps the current page's link in view. */
export function useActiveLinkInView<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const { pathname } = useLocation();

  useEffect(() => {
    ref.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [pathname]);

  return ref;
}
