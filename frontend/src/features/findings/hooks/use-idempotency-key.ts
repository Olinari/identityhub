import { useCallback, useEffect, useRef } from 'react';
import type { FieldValues, UseFormWatch } from 'react-hook-form';

function newIdempotencyKey(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** A retry of the same content reuses the key, so the server answers with the ticket it already created. */
export function useIdempotencyKey<T extends FieldValues>(watch: UseFormWatch<T>, projectKey: string) {
  const key = useRef(newIdempotencyKey());
  const sent = useRef(false);

  const renew = useCallback(() => {
    key.current = newIdempotencyKey();
    sent.current = false;
  }, []);

  const take = useCallback(() => {
    sent.current = true;
    return key.current;
  }, []);

  useEffect(() => {
    const subscription = watch(() => {
      if (sent.current) renew();
    });
    return () => subscription.unsubscribe();
  }, [watch, renew]);

  useEffect(() => {
    renew();
  }, [projectKey, renew]);

  return { take, renew };
}
