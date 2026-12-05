import { createContext, useContext } from 'react';

/** Inside a modal <dialog>, menus mount in the dialog: on <body> they'd be inert and painted underneath it. */
const PortalContainerContext = createContext<HTMLElement | null>(null);

export const PortalContainerProvider = PortalContainerContext.Provider;

export function usePortalContainer(): HTMLElement | undefined {
  return useContext(PortalContainerContext) ?? undefined;
}
