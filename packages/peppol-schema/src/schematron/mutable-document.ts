/**
 * @description Deeply mutable, widened view of a decoded document for specs that deliberately construct invalid documents.
 */

import type * as DateTime from 'effect/DateTime';

import type { PeppolCreditNote } from '#/schemas/peppol-credit-note-schema.ts';
import type { PeppolInvoice } from '#/schemas/peppol-invoice-schema.ts';

/**
 * @description Mutable view of a PEPPOL document used by specs that deliberately construct invalid documents.
 */
export type MutablePeppolDocument = {
  -readonly [Key in keyof PeppolInvoice | keyof PeppolCreditNote]?:
    | MutableDocument<
        NonNullable<
          (Key extends keyof PeppolInvoice ? PeppolInvoice[Key] : never) | (Key extends keyof PeppolCreditNote ? PeppolCreditNote[Key] : never)
        >
      >
    | undefined;
};

/**
 * @description Removes readonly modifiers and widens literal/enum leaves so specs can assign placeholder or invalid values.
 */
export type MutableDocument<T> = T extends string
  ? string | undefined
  : T extends number
    ? number | undefined
    : T extends boolean
      ? boolean | undefined
      : T extends DateTime.DateTime
        ? string | undefined
        : T extends ReadonlyArray<infer Element>
          ? Array<MutableDocument<Element>> | undefined
          : T extends object
            ? {
                -readonly [Key in keyof T]?: MutableDocument<T[Key]> | undefined;
              }
            : T | undefined;
