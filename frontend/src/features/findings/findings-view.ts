import {
  FINDING_SORT_FIELDS,
  SORT_ORDERS,
  type FindingSortField,
  type SortOrder,
} from '@identityhub/contract';

/** Which slice of a project's tickets the table shows. Lives in the URL. */
export interface FindingsView {
  page: number;
  sort: FindingSortField;
  order: SortOrder;
}

export const DEFAULT_VIEW: FindingsView = { page: 1, sort: 'created', order: 'desc' };

function oneOf<T extends string>(allowed: readonly T[], value: string | null, fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

export function parseFindingsView(params: URLSearchParams): FindingsView {
  const page = Number(params.get('page'));
  return {
    page: Number.isInteger(page) && page >= 1 && page <= 10_000 ? page : DEFAULT_VIEW.page,
    sort: oneOf(FINDING_SORT_FIELDS, params.get('sort'), DEFAULT_VIEW.sort),
    order: oneOf(SORT_ORDERS, params.get('order'), DEFAULT_VIEW.order),
  };
}

/** Defaults are left out, so a plain link stays plain. */
export function findingsViewParams(view: FindingsView): Record<string, string> {
  const params: Record<string, string> = {};
  if (view.page !== DEFAULT_VIEW.page) params.page = String(view.page);
  if (view.sort !== DEFAULT_VIEW.sort) params.sort = view.sort;
  if (view.order !== DEFAULT_VIEW.order) params.order = view.order;
  return params;
}

const FIRST_ORDER: Record<FindingSortField, SortOrder> = {
  created: 'desc',
  severity: 'desc',
  status: 'asc',
};

/** Back to page 1, because "page 3" means something else under a different order. */
export function sortBy(view: FindingsView, field: FindingSortField): FindingsView {
  const order: SortOrder = view.sort === field ? (view.order === 'asc' ? 'desc' : 'asc') : FIRST_ORDER[field];
  return { page: 1, sort: field, order };
}

export const SORT_LABELS: Record<FindingSortField, string> = {
  created: 'Created',
  severity: 'Severity',
  status: 'Status',
};

const ORDER_DESCRIPTIONS: Record<FindingSortField, Record<SortOrder, string>> = {
  created: { desc: 'newest first', asc: 'oldest first' },
  severity: { desc: 'most severe first', asc: 'least severe first' },
  status: { asc: 'To Do first', desc: 'Done first' },
};

export function describeSort(sort: FindingSortField, order: SortOrder): string {
  return `${SORT_LABELS[sort]}, ${ORDER_DESCRIPTIONS[sort][order]}`;
}
