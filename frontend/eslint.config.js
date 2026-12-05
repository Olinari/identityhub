import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

/**
 * Besides the usual TypeScript and hooks checks, this config enforces the
 * layering described in docs/frontend.md, under Structure. Imports may only point
 * "down":
 *
 *   app  ->  pages  ->  features  ->  components, lib
 *
 * and a feature is only ever imported through its index.ts.
 */
const restrict = (patterns) => ['error', { patterns }];

const FEATURE_INTERNALS = {
  group: ['@/features/*/*'],
  message: "Import a feature through its index (for example '@/features/jira'), not its internals.",
};
// Brand icons are imported from the folder's index, never file by file.
const VENDOR_ICON_INTERNALS = {
  group: ['@/components/icons/vendor/*'],
  message: "Import vendor icons from '@/components/icons/vendor'.",
};
const noLayer = (layer, from) => ({
  group: [`@/${layer}`, `@/${layer}/*`, `@/${layer}/**`],
  message: `${from} must not depend on ${layer}/.`,
});

export default tseslint.config(
  { ignores: ['dist', 'node_modules'] },
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
    },
  },
  {
    files: ['src/lib/**'],
    rules: {
      'no-restricted-imports': restrict([
        noLayer('components', 'lib/'),
        noLayer('features', 'lib/'),
        noLayer('pages', 'lib/'),
        noLayer('app', 'lib/'),
      ]),
    },
  },
  {
    files: ['src/components/**'],
    rules: {
      'no-restricted-imports': restrict([
        VENDOR_ICON_INTERNALS,
        noLayer('features', 'components/'),
        noLayer('pages', 'components/'),
        noLayer('app', 'components/'),
      ]),
    },
  },
  {
    // A feature never imports another feature: where two meet, a page joins them.
    files: ['src/features/**'],
    rules: {
      'no-restricted-imports': restrict([
        VENDOR_ICON_INTERNALS,
        noLayer('features', 'A feature'),
        noLayer('pages', 'features/'),
        noLayer('app', 'features/'),
      ]),
    },
  },
  {
    files: ['src/pages/**'],
    rules: {
      'no-restricted-imports': restrict([FEATURE_INTERNALS, VENDOR_ICON_INTERNALS, noLayer('app', 'pages/')]),
    },
  },
  {
    files: ['src/app/**', 'test/**'],
    rules: {
      'no-restricted-imports': restrict([FEATURE_INTERNALS, VENDOR_ICON_INTERNALS]),
    },
  },
);
