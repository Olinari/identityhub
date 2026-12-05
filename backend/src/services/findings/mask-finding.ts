import type { CreateFindingInput, Redaction } from '@identityhub/contract';
import { sha256Hex } from '../../security/crypto';
import { maskSecrets } from '../../security/secret-masker';
import type { MaskedFinding } from '../../domain/finding-record';

export function maskFinding(input: CreateFindingInput): { masked: MaskedFinding; redactions: Redaction[] } {
  const title = maskSecrets(input.title);
  const description = maskSecrets(input.description);
  const identity = input.identity ? maskSecrets(input.identity) : undefined;
  const redactions: Redaction[] = [
    ...title.found.map((found) => ({ ...found, field: 'title' as const })),
    ...description.found.map((found) => ({ ...found, field: 'description' as const })),
    ...(identity?.found ?? []).map((found) => ({ ...found, field: 'identity' as const })),
  ];

  const masked: MaskedFinding = {
    projectKey: input.projectKey,
    title: title.text,
    description: description.text,
    identity: identity?.text ?? null,
    findingType: input.findingType,
    severity: input.severity,
    requestHash: sha256Hex(
      JSON.stringify([
        input.projectKey,
        title.text,
        description.text,
        identity?.text ?? null,
        input.findingType,
        input.severity,
      ]),
    ),
  };
  return { masked, redactions };
}
