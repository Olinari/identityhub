// Runs before a workspace is known, or across workspaces.
import { transaction, type Db } from '../../infrastructure/db/database';
import type { UserRecord } from '../../domain/user-record';

export class UserRepository {
  constructor(private readonly db: Db) {}

  findByEmail(email: string): UserRecord | undefined {
    const row = this.db
      .prepare('SELECT id, tenant_id, email, password_hash FROM users WHERE email = ?')
      .get(email);
    if (!row) return undefined;
    return {
      id: String(row.id),
      tenantId: String(row.tenant_id),
      email: String(row.email),
      passwordHash: String(row.password_hash),
    };
  }

  workspaceNameTaken(name: string): boolean {
    return this.db.prepare('SELECT 1 FROM tenants WHERE name = ? COLLATE NOCASE').get(name) !== undefined;
  }

  createWithTenant(input: {
    tenantId: string;
    tenantName: string;
    userId: string;
    email: string;
    passwordHash: string;
    now: string;
  }): void {
    transaction(this.db, () => {
      this.db
        .prepare('INSERT INTO tenants (id, name, created_at) VALUES (?, ?, ?)')
        .run(input.tenantId, input.tenantName, input.now);
      this.db
        .prepare('INSERT INTO users (id, tenant_id, email, password_hash, created_at) VALUES (?, ?, ?, ?, ?)')
        .run(input.userId, input.tenantId, input.email, input.passwordHash, input.now);
    });
  }
}
