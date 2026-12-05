// Bound to one workspace; no method takes a tenant id.
export type ForTenant<R> = (tenantId: string) => R;
