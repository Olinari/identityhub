import type { ConnectorProvider, ConnectorsDto } from '@identityhub/contract';
import type { Config } from '../config';
import type { ConnectorRegistry, ConnectorTypes } from '../integrations/connectors/connector';
import type { Clock } from '../infrastructure/clock';
import { decryptSecret, encryptSecret } from '../security/crypto';
import type { ConnectionRecord } from '../domain/connection-record';
import type { ConnectionRepository } from '../repositories/tenant/connection-repository';
import type { ForTenant } from '../repositories/tenant/for-tenant';

/** The only place a credential is encrypted or decrypted; a decrypted one leaves only inside a client. */
export class ConnectionService {
  constructor(
    private readonly connections: ForTenant<ConnectionRepository>,
    private readonly connectors: ConnectorRegistry,
    private readonly config: Config,
    private readonly clock: Clock,
  ) {}

  list(tenantId: string): ConnectorsDto {
    return { jira: this.get(tenantId, 'jira'), anthropic: this.get(tenantId, 'anthropic') };
  }

  get<P extends ConnectorProvider>(tenantId: string, provider: P): ConnectorTypes[P]['dto'] {
    const stored = this.read(tenantId, provider);
    if (!stored) return { connected: false };
    const { status, verifiedAt } = stored.record;
    return this.connectors[provider].describe({ connected: true, status, verifiedAt }, stored.settings);
  }

  /** Nothing is stored unless the service accepts the credential. */
  async connect<P extends ConnectorProvider>(
    tenantId: string,
    userId: string,
    provider: P,
    body: unknown,
  ): Promise<ConnectorTypes[P]['dto']> {
    const connector = this.connectors[provider];
    const { settings, secret } = await connector.verify(connector.inputSchema.parse(body));
    this.connections(tenantId).upsert({
      provider,
      settings,
      secretEnc: encryptSecret(secret, this.config.encryptionKey),
      verifiedAt: this.clock.now().toISOString(),
      createdBy: userId,
    });
    return this.get(tenantId, provider);
  }

  assertUsable(tenantId: string, provider: ConnectorProvider): void {
    const record = this.connections(tenantId).get(provider);
    if (!record) throw this.connectors[provider].notConnected();
    if (record.status === 'invalid') throw this.connectors[provider].credentialInvalid();
  }

  disconnect(tenantId: string, provider: ConnectorProvider): void {
    this.connections(tenantId).delete(provider);
  }

  /** A rejected credential marks the connection invalid, so later calls fail fast and the UI asks to reconnect. */
  async withClient<P extends ConnectorProvider, T>(
    tenantId: string,
    provider: P,
    fn: (client: ConnectorTypes[P]['client'], settings: ConnectorTypes[P]['settings']) => Promise<T>,
    context: ConnectorTypes[P]['context'] = {},
  ): Promise<T> {
    const connector = this.connectors[provider];
    const stored = this.read(tenantId, provider);
    if (!stored) throw connector.notConnected();
    if (stored.record.status === 'invalid') throw connector.credentialInvalid();

    const client = connector.client(stored.settings, decryptSecret(stored.record.secretEnc, this.config.encryptionKey));
    try {
      return await fn(client, stored.settings);
    } catch (error) {
      if (connector.rejectsCredential(error)) {
        this.connections(tenantId).markInvalid(provider, stored.record.secretEnc);
      }
      throw connector.toAppError(error, context);
    }
  }

  private read<P extends ConnectorProvider>(
    tenantId: string,
    provider: P,
  ): { record: ConnectionRecord; settings: ConnectorTypes[P]['settings'] } | undefined {
    const record = this.connections(tenantId).get(provider);
    if (!record) return undefined;
    return { record, settings: this.connectors[provider].settingsSchema.parse(record.settings) };
  }
}
