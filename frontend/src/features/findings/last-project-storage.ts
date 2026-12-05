import { parseProjectKey } from './parse-project-key';

const storageKey = (userId: string) => `identityhub:last-project:${userId}`;

export const lastProjectStorage = {
  read(userId: string): string | null {
    try {
      return parseProjectKey(window.localStorage.getItem(storageKey(userId)));
    } catch {
      return null;
    }
  },
  remember(userId: string, projectKey: string): void {
    try {
      window.localStorage.setItem(storageKey(userId), projectKey);
    } catch {
      // Storage can be unavailable (private mode, blocked); the URL still holds the choice.
    }
  },
};
