import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { NewReservation } from '../../src/domain/finding-record';
import { openDatabase } from '../../src/infrastructure/db/database';
import { FindingRepository } from '../../src/repositories/tenant/finding-repository';

function repository(): FindingRepository {
  const db = openDatabase(':memory:');
  db.prepare("INSERT INTO tenants (id, name, created_at) VALUES ('t1', 'Acme', '2026-01-01')").run();
  return new FindingRepository(db, 't1');
}

const reservation = (overrides: Partial<NewReservation>): NewReservation => ({
  id: randomUUID(),
  projectKey: 'SEC',
  title: 'Exposed key',
  identity: null,
  findingType: 'exposed_secret',
  severity: 'high',
  fingerprint: null,
  previousIssueKey: null,
  source: 'api',
  createdByUserId: null,
  createdByApiKeyId: null,
  idempotencyKey: null,
  requestHash: 'hash',
  createdAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

// Two requests for the same finding can both pass the lookup; the unique indexes let only one reserve.
describe('reserving a finding', () => {
  it('keeps out a second reservation with the same Idempotency-Key', () => {
    const findings = repository();
    expect(findings.reserve(reservation({ idempotencyKey: 'k1' }))).toBeDefined();
    expect(findings.reserve(reservation({ idempotencyKey: 'k1' }))).toBeUndefined();
  });

  it('keeps out a second active reservation for the same problem', () => {
    const findings = repository();
    expect(findings.reserve(reservation({ fingerprint: 'f1' }))).toBeDefined();
    expect(findings.reserve(reservation({ fingerprint: 'f1' }))).toBeUndefined();
  });
});
