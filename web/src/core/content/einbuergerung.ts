// Einbürgerungstest catalogue — schema and Bundesland list.
// Data: EINBUERGERUNGSTEST/fragen.json (see that folder's README for provenance).

import { z } from 'zod';

/** The 16 Bundesländer, keyed by the code the catalogue uses for state question ids. */
export const STATES = {
  BW: 'Baden-Württemberg',
  BY: 'Bayern',
  BE: 'Berlin',
  BB: 'Brandenburg',
  HB: 'Bremen',
  HH: 'Hamburg',
  HE: 'Hessen',
  MV: 'Mecklenburg-Vorpommern',
  NI: 'Niedersachsen',
  NW: 'Nordrhein-Westfalen',
  RP: 'Rheinland-Pfalz',
  SL: 'Saarland',
  SN: 'Sachsen',
  ST: 'Sachsen-Anhalt',
  SH: 'Schleswig-Holstein',
  TH: 'Thüringen',
} as const;

export type StateCode = keyof typeof STATES;
export const STATE_CODES = Object.keys(STATES) as StateCode[];

export function isStateCode(value: unknown): value is StateCode {
  return typeof value === 'string' && Object.hasOwn(STATES, value);
}

export const EbtQuestion = z
  .object({
    id: z.string().regex(/^(\d{1,3}|[A-Z]{2}-\d{1,2})$/),
    part: z.enum(['general', 'state']),
    state: z.enum(STATE_CODES as [StateCode, ...StateCode[]]).optional(),
    question: z.string().min(1),
    options: z.array(z.string().min(1)).length(4),
    answer: z.number().int().min(0).max(3),
    images: z.array(z.string().regex(/^[\w-]+\.webp$/)).min(1).max(4).optional(),
    imageMode: z.enum(['options', 'stem']).optional(),
    imageCredit: z.string().optional(),
  })
  .refine(q => (q.part === 'state') === (q.state !== undefined), 'state questions (and only those) carry a state')
  .refine(q => (q.images === undefined) === (q.imageMode === undefined), 'images and imageMode go together')
  .refine(q => q.imageMode !== 'options' || q.images?.length === 4, 'option images need exactly 4 pictures');

export type EbtQuestion = z.infer<typeof EbtQuestion>;
