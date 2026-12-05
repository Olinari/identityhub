import type { PersonDto } from '@identityhub/contract';
import type { ReactNode } from 'react';

/** The page supplies the people picker, since one feature never imports another. */
export type OwnerField = (field: {
  value: PersonDto | null;
  onChange: (person: PersonDto | null) => void;
  disabled: boolean;
}) => ReactNode;
