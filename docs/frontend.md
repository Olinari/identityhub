# Frontend

How the React app is structured, how it loads and changes data, where state lives, and how it handles errors and accessibility. What the user sees in each state, and the wording, is in [user-experience.md](user-experience.md).

React 19, Vite, React Router, TanStack Query (React Query), React Hook Form + zod, Tailwind.

## Structure

```
frontend/src/
  app/            AppProviders (QueryClient, Router, Toasts), AppRoutes, AuthGate, GuestGate, AppShell
  pages/          one file per route: composes features and places boundaries
                  TicketsPage, DigestPage, ConnectorsPage, SettingsPage, LoginPage, RegisterPage
  features/
    auth/         LoginForm, RegisterForm, session queries, logout
    connectors/   ConnectorCard (the frame every service shares), JiraConnectorCard,
                  AnthropicConnectorCard, ConnectJiraForm, ConnectAnthropicForm,
                  JiraConnectionGate, RequiredConnectors
    jira/         ProjectPicker, ProjectMultiSelect, ProjectName: data read from Jira
    findings/     RecentTickets, TicketsTable, SeverityBadge, StatusBadge,
                  CreateTicketDialog, SecretWarning, TicketOutcomeNotice
    api-keys/     ApiKeysCard, ApiKeyList, CreateApiKeyDialog, NewKeyReveal
    digest/       DigestCard: the blog digest's on/off and project, Check now and its last result
  components/
    ui/           library components: button, input, select, popover, command, table,
                  dialog (native), confirm-dialog, badge, alert, skeleton, sonner, ...
    icons/vendor/ brand marks (JiraIcon)
    jira-issue-link.tsx, async-boundary.tsx, error-fallback.tsx
  lib/            api.ts (fetch wrapper, ApiError), query-client.ts, cn.ts, apply-server-error.ts
```

The feature folder is called `findings` because that is what is reported (and what the API calls it); what the user sees is the ticket it becomes, so the screens say "ticket".

Each feature folder has the same shape: `api.ts` (query definitions and mutation hooks), `hooks/` (state, effects and handlers, as `use-*.ts`), `components/`, and `index.ts` with its public exports.

**How components are written.** A component mostly reads as JSX: its state, effects and handlers live in a custom hook beside it (`CreateTicketDialog` uses `useCreateTicketForm`), and anything more than a few lines of markup is its own small component, composed by the parent (`TicketsTable` is `SortableHead`, `TicketRow` and `TicketsTableFooter`). Pages only compose: `TicketsPage` is two hooks (`useTicketsNavigation`, `useTicketCreation`) and components. A file is named after its main export (`use-create-ticket-form.ts` → `useCreateTicketForm`). Comments are kept for the non-obvious why only.

Three layers, with imports allowed in one direction only (checked by a lint rule):

| Layer | Knows about | Does not |
|---|---|---|
| `components/` (library components, icons, small shared pieces) | Props, styling, accessibility | Fetch data or know what a "finding" is |
| `features/*` | One domain area: its data, its components | Import another feature, even through its index. When one needs another's piece (the API-key dialog needs the project chooser), the page passes it in |
| `pages/*` | Which features appear together and where the boundaries go | Fetch data or hold business rules |

## Tickets page

The page is the tickets table from the brief's mockup. Creating a ticket is an action on that page, in a dialog, rather than a second panel competing for space.

```
TicketsPage
└─ JiraConnectionGate              no connection → EmptyState linking to Connectors; invalid → Banner
   ├─ toolbar
   │  ├─ ProjectPicker             combobox; result list suspends, input never does
   │  └─ "Create ticket"           disabled, with the reason, until a project is chosen
   ├─ TicketOutcomeNotice          created | already open, with "View in Jira"
   ├─ AsyncBoundary
   │  └─ RecentTickets             title, Refresh, stale notices, pager
   │     └─ TicketsTable           Severity · Title · Created · Status · View in Jira
   └─ CreateTicketDialog           native <dialog>
      ├─ title, description, identity, finding type, severity
      └─ SecretWarning             pure: checks the typed text against the contract's secret patterns
```

```
┌──────────────────────────────────────────────────────────────────────┐
│ IdentityHub  Tickets  Blog digest  Connectors  Settings    [Log out] │
├──────────────────────────────────────────────────────────────────────┤
│ Tickets                                                              │
│ Jira project [ SEC – Security          ▾ ]          [ + Create ticket ]│
│ ┌ Recent tickets · Security ───────────────────────────── Refresh ┐ │
│ │ Severity ⇅  Title                       Created ▾    Status ⇅     │ │
│ │ (Critical)  Stale service account: svc… 3 minutes ago (To Do)   ↗ │ │
│ │ (High)      Overprivileged key: AKIA…   2 hours ago  (In Progress)│ │
│ │ (Medium)    Expiring credential: sp-…   Yesterday    (Done)       │ │
│ │ Rows 1–10 of 27 · sorted by Created, newest first  [Prev] [Next]  │ │
│ └───────────────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────┘
```

- Sortable headers are buttons inside `<th>`, with `aria-sort` on the `<th>`. Clicking the active column flips the order; another column starts in its natural direction (most severe first, To Do first, newest first). Changing sort goes back to page 1.
- Every link to a Jira issue is the same `JiraIssueLink`: the Jira icon and "View in Jira", opening a new tab with `rel="noopener noreferrer"`. The title also links to the issue, since the brief asks for each ticket to be clickable.
- On narrow screens the table scrolls inside its card; the page itself never scrolls sideways.

## Connectors page

```
ConnectorsPage
└─ AsyncBoundary                  one request (GET /api/connectors) feeds both cards
   ├─ JiraConnectorCard           ConnectorCard + ConnectJiraForm (site URL, email, API token)
   └─ AnthropicConnectorCard      ConnectorCard + ConnectAnthropicForm (API key)
```

`ConnectorCard` is the frame every service shares, in one of three states: not connected (the service's form), connected (status, the service's own rows, last verified, Disconnect with a confirm dialog), or rejected by the service (a warning, the summary, and the form again to reconnect, prefilled where it can be). A service supplies only its name, icon, rows and form. Credentials are checked with the service before saving, so a rejected one comes back on its field.

## Blog digest page

```
DigestPage
└─ AsyncBoundary
   └─ RequiredConnectors          Anthropic "writes the summaries", Jira "takes the tickets":
      │                           which is missing or broken, with a link to Connectors
      └─ DigestCard (ready)       on/off, project (the page passes the Jira feature's ProjectPicker),
                                  Check now, and the last check: filed post with its ticket, or what went wrong
```

While a connector is missing, `DigestCard` doesn't offer what would fail: the on switch is disabled and Check now isn't shown. Turning it off stays possible. Check now is also hidden while the digest is off.

## Settings page

```
SettingsPage
└─ ApiKeysCard
   ├─ ApiKeyList                  name, prefix, projects, last used, expiry, stale marker, Revoke (confirm dialog)
   ├─ CreateApiKeyDialog          name, allowed projects, expiry
   └─ NewKeyReveal                shown once, with copy and a ready-to-paste curl example
```

API keys stay in Settings: they are credentials others use to call IdentityHub, not connections to another service.

## Reading data: Suspense

- Reads use `useSuspenseQuery`. A component only renders once its data exists, so there are no `if (isLoading)` branches and `data` is never `undefined` in the types.
- Loading and failure belong to the nearest `AsyncBoundary`: a `Suspense` with a skeleton fallback, wrapped in an error boundary that is wired to React Query's reset so "Try again" actually refetches.
- Boundaries are per panel, not per page: project picker, tickets table, connector cards, API key list. A slow or failing panel never blanks the others.
- Skeletons have the shape of the content they replace: the tickets table loads as skeleton rows under the real column headers, not a spinner.
- No skeleton flashes on updates. Changing page, sort or project runs inside `useTransition`, so React keeps the current rows on screen, dimmed, until the next view is ready. This keeps the Suspense model (no `isLoading` branches) where React Query's `placeholderData` would have brought them back.
- Project search uses `useDeferredValue`, so typing never swaps the result list for a skeleton.
- Pages are lazy-loaded with `React.lazy` under a page-level `Suspense`.
- Queries are defined once per feature with `queryOptions()` factories. Keys are never written by hand in components.

## Writing data: mutations

- Writes use `useMutation`. Suspense and error boundaries do not cover event handlers, so the component that owns a form renders its own pending and error states.
- Creating a ticket is not optimistic. The row needs Jira's issue key, and the request can legitimately end as "already open" instead of "created". Showing a ticket before Jira confirms it would be a lie the UI might have to take back.
- On success the project's ticket list is invalidated and refetched. The cache is not edited by hand: with paging and three sort orders, where a new row belongs is the server's decision.
- The form sends an idempotency key, generated when the dialog's form is first created and renewed after each success. A double click or a retry after a timeout cannot create two tickets.

## Errors

`lib/api.ts` is the only place `fetch` is called. Any non-2xx response becomes a typed `ApiError { status, code, message, details }` parsed from the contract's error body. Where it is shown depends on what it is:

| Error | Where it appears |
|---|---|
| 401 on any request | Query cache cleared, redirect to `/login` with a notice, return to the same page after login |
| Field validation (400 with details) | On the fields themselves, through React Hook Form's `setError`. Focus moves to the first invalid field |
| Known situations (`jira_not_connected`, `jira_credentials_invalid`, and the same two for Anthropic) | Their own UI: an empty state with "Connect Jira", a reconnect banner, or the digest page's "connect what this needs first". Any request that gets one refetches the connectors, so every page switches state together. Never a generic error |
| A failed refresh of the tickets table | The last list stays on screen, dimmed and marked stale, with "Try again" (the mockup's error state) |
| Statuses could not be read from Jira (`statusStale`) | The rows stay; a notice gives the server's reason and says statuses may be out of date |
| Any other failed read with nothing to show yet | The panel's `ErrorFallback`: the message and "Try again" |
| Any other failed write | Inline alert inside the dialog. The dialog stays open and typed text is kept |

Messages come from the server's error mapping ([user-experience.md](user-experience.md)). The UI never shows a raw status code or exception text.

## State ownership

| State | Lives in | Why |
|---|---|---|
| Session, connectors, projects, tickets, API keys, digest | React Query cache | Server data has one copy and one refresh mechanism |
| Form values and field errors | React Hook Form | Local to the form, validated by the contract's zod schema. The create dialog's form stays mounted, so closing and reopening it keeps what was typed |
| Selected project, page, sort, order | URL (`?project=SEC&page=2&sort=severity`; defaults omitted) | Survives refresh, back button and sharing a link. Switching project resets the others |
| Dialog open, outcome notice, revealed key | `useState` in the owning component | Nobody else needs it |

There is no global store. Nothing is shared between components that isn't server data or the URL.

## UI library

Buttons, inputs, selects, popovers, tables, toasts and skeletons follow shadcn/ui: the component source lives in `components/ui`, built on Radix primitives and Tailwind. Icons come from lucide-react.

- The code is in the repo, readable and adjustable, with no large runtime dependency.
- Radix supplies keyboard handling, focus management and ARIA roles for menus and selects, the parts most often wrong in hand-built controls.
- **Dialogs are the browser's native `<dialog>`** (`showModal()`), not a library. The platform now provides what dialog libraries used to emulate: the top layer, a real backdrop, making the rest of the page inert, Escape handling and focus return. `components/ui/dialog.tsx` wraps it in a small controlled API, and `confirm-dialog.tsx` builds the destructive confirmations on it (`role="alertdialog"`, focus starts on Cancel). Menus opened inside a dialog render inside the dialog element, so they sit in the same top layer and stay usable.
- **Vendor icons are kept apart** in `components/icons/vendor/`, one file per brand (only Jira today), each a plain SVG using `currentColor`. A lint rule makes features import them only through that folder's index. They label things that concern that product, such as "View in Jira" links and the Jira connector card. Anthropic's card uses a generic lucide icon instead of a brand mark.

## Accessibility

- Every input is named by its visible label. Errors are tied to their field with `aria-describedby`.
- Dialogs: focus goes to the first field on open and back to the trigger on close; confirmations open with focus on Cancel.
- After a failed submit, focus moves to the first invalid field. Outcomes, refreshes and toasts are announced through live regions.
- Sortable column headers expose their state with `aria-sort`; links that open a new tab say so.
- Colour is never the only signal: severity and status pills carry their text, warnings carry an icon and text.
