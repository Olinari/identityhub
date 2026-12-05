import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { GENERIC_ERROR_MESSAGE, isApiError } from './api';

/** Puts server field errors on their fields; returns what's left for the form-level alert, or null. */
export function applyServerError<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fields: readonly Path<T>[],
): string | null {
  if (!isApiError(error)) {
    return GENERIC_ERROR_MESSAGE;
  }

  let mapped = 0;
  const unmapped: string[] = [];
  for (const detail of error.details) {
    const field = fields.find((name) => name === detail.field);
    if (field) {
      setError(field, { type: 'server', message: detail.message }, { shouldFocus: mapped === 0 });
      mapped += 1;
    } else {
      unmapped.push(detail.message);
    }
  }

  if (mapped === 0) return error.message;
  return unmapped.length > 0 ? unmapped.join(' ') : null;
}
