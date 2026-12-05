import { z } from 'zod';

export const FINDING_TYPES = [
  'stale',
  'overprivileged',
  'expiring_credential',
  'exposed_secret',
  'other',
] as const;
export type FindingType = (typeof FINDING_TYPES)[number];

export const SEVERITIES = ['critical', 'high', 'medium', 'low'] as const;
export type Severity = (typeof SEVERITIES)[number];

export const SEVERITY_LABELS: Record<Severity, string> = {
  critical: 'Critical',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

export const FINDING_TYPE_LABELS: Record<FindingType, string> = {
  stale: 'Stale identity',
  overprivileged: 'Overprivileged',
  expiring_credential: 'Expiring credential',
  exposed_secret: 'Exposed secret',
  other: 'Other',
};

const emptyToUndefined = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

export const projectKeySchema = z
  .string({ required_error: 'Project is required' })
  .trim()
  .toUpperCase()
  .regex(/^[A-Z][A-Z0-9_]{1,9}$/, 'Enter a Jira project key, for example SEC');

/** Who should fix it: a person picked from Jira, or an email Jira may know. */
export const ownerSchema = z.union([
  z.object({ accountId: z.string().trim().min(1).max(128) }).strict(),
  z
    .object({
      email: z.string().trim().toLowerCase().email('Enter the owner’s email address').max(254),
    })
    .strict(),
]);
export type FindingOwner = z.infer<typeof ownerSchema>;

export const createFindingSchema = z
  .object({
    projectKey: projectKeySchema,
    title: z
      .string({ required_error: 'Title is required' })
      .trim()
      .min(1, 'Title is required')
      .max(255, 'Title must be 255 characters or fewer'),
    description: z
      .string({ required_error: 'Description is required' })
      .trim()
      .min(1, 'Description is required')
      .max(10_000, 'Description must be 10,000 characters or fewer'),
    identity: z.preprocess(
      emptyToUndefined,
      z.string().trim().max(200, 'Identity must be 200 characters or fewer').optional(),
    ),
    findingType: z.preprocess(emptyToUndefined, z.enum(FINDING_TYPES).default('other')),
    severity: z.preprocess(emptyToUndefined, z.enum(SEVERITIES).default('medium')),
    owner: ownerSchema.optional(),
  })
  .strict();
export type CreateFindingInput = z.infer<typeof createFindingSchema>;

const emailSchema = z
  .string({ required_error: 'Email is required' })
  .trim()
  .toLowerCase()
  .email('Enter a valid email address')
  .max(254);

export const registerSchema = z
  .object({
    email: emailSchema,
    password: z
      .string({ required_error: 'Password is required' })
      .min(10, 'Use at least 10 characters')
      .max(200, 'Password is too long'),
    workspaceName: z
      .string({ required_error: 'Workspace name is required' })
      .trim()
      .min(1, 'Workspace name is required')
      .max(80, 'Use 80 characters or fewer'),
  })
  .strict();
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z
  .object({
    email: emailSchema,
    password: z.string({ required_error: 'Password is required' }).min(1, 'Password is required').max(200),
  })
  .strict();
export type LoginInput = z.infer<typeof loginSchema>;

export const connectJiraSchema = z
  .object({
    siteUrl: z
      .string({ required_error: 'Site URL is required' })
      .trim()
      .min(1, 'Site URL is required')
      .max(200),
    email: emailSchema,
    apiToken: z
      .string({ required_error: 'API token is required' })
      .trim()
      .min(1, 'API token is required')
      .max(2000),
  })
  .strict();
export type ConnectJiraInput = z.infer<typeof connectJiraSchema>;

export const connectAnthropicSchema = z
  .object({
    apiKey: z
      .string({ required_error: 'API key is required' })
      .trim()
      .min(1, 'API key is required')
      .max(500)
      .regex(/^sk-ant-[A-Za-z0-9_-]+$/, 'An Anthropic API key starts with sk-ant-'),
  })
  .strict();
export type ConnectAnthropicInput = z.infer<typeof connectAnthropicSchema>;

export const CONNECTOR_PROVIDERS = ['jira', 'anthropic'] as const;
export type ConnectorProvider = (typeof CONNECTOR_PROVIDERS)[number];

export const API_KEY_SCOPES = ['findings:create', 'findings:read'] as const;
export type ApiKeyScope = (typeof API_KEY_SCOPES)[number];

export const createApiKeySchema = z
  .object({
    name: z.string({ required_error: 'Name is required' }).trim().min(1, 'Name is required').max(60),
    /** "*" is an explicit choice of all projects. */
    allowedProjects: z.union([
      z.literal('*'),
      z.array(projectKeySchema).min(1, 'Choose at least one project').max(50),
    ]),
    /** null means it never expires. */
    expiresInDays: z.union([z.number().int().min(1).max(365), z.null()]).default(90),
    scopes: z
      .array(z.enum(API_KEY_SCOPES))
      .min(1, 'Choose at least one permission')
      .max(API_KEY_SCOPES.length)
      .default(['findings:create']),
  })
  .strict();
export type CreateApiKeyInput = z.infer<typeof createApiKeySchema>;

export const updateDigestSettingsSchema = z
  .object({
    enabled: z.boolean(),
    projectKey: z.union([projectKeySchema, z.null()]),
  })
  .strict()
  .refine((settings) => !settings.enabled || settings.projectKey !== null, {
    message: 'Choose the project digest tickets go to',
    path: ['projectKey'],
  });
export type UpdateDigestSettingsInput = z.infer<typeof updateDigestSettingsSchema>;

export const FINDINGS_PAGE_SIZE = 10;
export const FINDING_SORT_FIELDS = ['created', 'severity', 'status'] as const;
export type FindingSortField = (typeof FINDING_SORT_FIELDS)[number];
export const SORT_ORDERS = ['asc', 'desc'] as const;
export type SortOrder = (typeof SORT_ORDERS)[number];
