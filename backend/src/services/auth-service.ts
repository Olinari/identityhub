import { randomUUID } from 'node:crypto';
import type { ApiErrorDetail, LoginInput, RegisterInput, SessionDto } from '@identityhub/contract';
import { hashPassword, verifyPassword } from '../security/password';
import type { Config } from '../config';
import { isUniqueViolation } from '../infrastructure/db/database';
import type { Clock } from '../infrastructure/clock';
import { randomToken, sha256Hex } from '../security/crypto';
import { errors } from '../errors/app-error';
import type { SessionRecord } from '../domain/session-record';
import type { SessionRepository } from '../repositories/system/session-repository';
import type { UserRepository } from '../repositories/system/user-repository';

const TOUCH_INTERVAL_MS = 60_000;

export interface StartedSession {
  /** Goes into the cookie; only its hash is stored. */
  token: string;
  session: SessionDto;
}

export class AuthService {
  /** Verified against when the email is unknown, so both failure cases take the same time. */
  private dummyHash: Promise<string> | undefined;

  constructor(
    private readonly users: UserRepository,
    private readonly sessions: SessionRepository,
    private readonly config: Config,
    private readonly clock: Clock,
  ) {}

  async register(input: RegisterInput): Promise<StartedSession> {
    this.assertAvailable(input);
    const tenantId = randomUUID();
    const userId = randomUUID();
    const tenantName = input.workspaceName;
    const passwordHash = await hashPassword(input.password, this.config.passwordHashCost);
    try {
      this.users.createWithTenant({
        tenantId,
        tenantName,
        userId,
        email: input.email,
        passwordHash,
        now: this.clock.now().toISOString(),
      });
    } catch (error) {
      // A concurrent sign-up won the unique index while we hashed: answer as if this one came later.
      if (isUniqueViolation(error)) this.assertAvailable(input);
      throw error;
    }
    return this.startSession({ userId, email: input.email, tenantId, tenantName });
  }

  /** Unique across the whole app, ignoring case. */
  private assertAvailable(input: RegisterInput): void {
    const taken: ApiErrorDetail[] = [];
    if (this.users.findByEmail(input.email)) {
      taken.push({ field: 'email', message: 'An account with this email already exists.' });
    }
    if (this.users.workspaceNameTaken(input.workspaceName)) {
      taken.push({ field: 'workspaceName', message: 'A workspace with this name already exists.' });
    }
    if (taken.length > 0) throw errors.validation(taken);
  }

  async login(input: LoginInput): Promise<StartedSession> {
    const user = this.users.findByEmail(input.email);
    if (!user) {
      this.dummyHash ??= hashPassword('not-a-real-password', this.config.passwordHashCost);
      await verifyPassword(input.password, await this.dummyHash);
      throw errors.invalidCredentials();
    }
    if (!(await verifyPassword(input.password, user.passwordHash))) {
      throw errors.invalidCredentials();
    }
    // A fresh session id on every login, so an id planted before login is useless after it.
    const started = this.startSession({ userId: user.id, email: user.email, tenantId: user.tenantId });
    const record = this.sessions.findByHash(sha256Hex(started.token))!;
    return { token: started.token, session: toPublicSession(record) };
  }

  resolve(token: string | undefined): SessionRecord | undefined {
    if (!token) return undefined;
    const idHash = sha256Hex(token);
    const record = this.sessions.findByHash(idHash);
    if (!record) return undefined;

    const now = this.clock.now();
    const expired = new Date(record.expiresAt).getTime() <= now.getTime();
    const idle = now.getTime() - new Date(record.lastSeenAt).getTime() > this.config.session.idleTtlMs;
    if (expired || idle) {
      this.sessions.delete(idHash);
      return undefined;
    }
    if (now.getTime() - new Date(record.lastSeenAt).getTime() > TOUCH_INTERVAL_MS) {
      this.sessions.touch(idHash, now.toISOString());
    }
    return record;
  }

  logout(token: string | undefined): void {
    if (token) this.sessions.delete(sha256Hex(token));
  }

  private startSession(input: {
    userId: string;
    email: string;
    tenantId: string;
    tenantName?: string;
  }): StartedSession {
    const now = this.clock.now();
    const token = randomToken(32);
    this.sessions.deleteExpired(now.toISOString());
    this.sessions.create({
      idHash: sha256Hex(token),
      userId: input.userId,
      tenantId: input.tenantId,
      now: now.toISOString(),
      expiresAt: new Date(now.getTime() + this.config.session.absoluteTtlMs).toISOString(),
    });
    return {
      token,
      session: {
        user: { id: input.userId, email: input.email },
        tenant: { id: input.tenantId, name: input.tenantName ?? '' },
      },
    };
  }
}

export function toPublicSession(record: SessionRecord): SessionDto {
  return {
    user: { id: record.userId, email: record.userEmail },
    tenant: { id: record.tenantId, name: record.tenantName },
  };
}
