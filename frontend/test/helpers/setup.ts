import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterAll, afterEach, beforeAll } from 'vitest';
import { server } from './server';

// findBy* and waitFor give up after 1 s by default, which a loaded machine can
// exceed. They return as soon as the condition holds, so this costs nothing
// on a passing test.
configure({ asyncUtilTimeout: 3000 });

// jsdom has the <dialog> element but not its methods. This is the small part
// of the behaviour the app relies on: the open attribute, the close event,
// and focus going back to whatever had it before the dialog opened.
if (typeof HTMLDialogElement.prototype.showModal !== 'function') {
  const openers = new WeakMap<HTMLDialogElement, Element | null>();
  const open = function (this: HTMLDialogElement) {
    openers.set(this, document.activeElement);
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.showModal = open;
  HTMLDialogElement.prototype.show = open;
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    if (!this.hasAttribute('open')) return;
    this.removeAttribute('open');
    const opener = openers.get(this);
    if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    this.dispatchEvent(new Event('close'));
  };
}

// jsdom does no layout, so it has no scrolling either. Scrolling into view is
// only a visual nicety here (the header nav on a phone): a no-op is enough.
if (typeof Element.prototype.scrollIntoView !== 'function') {
  Element.prototype.scrollIntoView = () => {};
}

// Any request a test did not plan for is a failure, not a silent pass.
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  cleanup();
  server.resetHandlers();
  window.localStorage.clear();
});
afterAll(() => server.close());
