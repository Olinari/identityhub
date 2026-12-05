export type Actor =
  | { type: 'user'; id: string; email: string }
  | { type: 'apiKey'; id: string; name: string }
  | { type: 'digest' };

export interface TenantContext {
  tenantId: string;
  actor: Actor;
  /** null means any project. Users are never restricted. */
  allowedProjects: string[] | null;
}

export function describeActor(actor: Actor): string {
  switch (actor.type) {
    case 'user':
      return actor.email;
    case 'apiKey':
      return `API key "${actor.name}"`;
    case 'digest':
      return 'the IdentityHub blog digest';
  }
}
