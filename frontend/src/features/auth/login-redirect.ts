export interface LoginRedirectState {
  from?: string;
  expired?: boolean;
}

/** Only in-app paths are followed after login, never another origin. */
export function safeReturnPath(from: string | undefined): string {
  return from && from.startsWith('/') && !from.startsWith('//') ? from : '/';
}
