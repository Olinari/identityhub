import type { Environment } from 'vitest/environments';
import { builtinEnvironments } from 'vitest/environments';

/**
 * jsdom, adjusted in two places where Node's own globals and jsdom's disagree.
 *
 * 1. AbortController / AbortSignal: tests call the real fetch (Node's),
 *    intercepted by MSW. Node's fetch only accepts its own AbortSignal, and
 *    React Query passes one with every request, so jsdom's replacement classes
 *    must not shadow the native ones.
 * 2. localStorage / sessionStorage: recent Node versions define these globals
 *    themselves (empty unless Node is started with a storage file), which
 *    hides jsdom's working implementation. Point them back at jsdom's.
 */
const environment: Environment = {
  name: 'jsdom-on-node',
  transformMode: 'web',
  async setup(global, options) {
    const { AbortController: NodeAbortController, AbortSignal: NodeAbortSignal } = global;
    const jsdom = await builtinEnvironments.jsdom.setup(global, options);

    global.AbortController = NodeAbortController;
    global.AbortSignal = NodeAbortSignal;

    const dom = global.jsdom as { window: Window } | undefined;
    if (dom) {
      for (const name of ['localStorage', 'sessionStorage'] as const) {
        Object.defineProperty(global, name, { value: dom.window[name], configurable: true, writable: true });
      }
    }
    return jsdom;
  },
};

export default environment;
