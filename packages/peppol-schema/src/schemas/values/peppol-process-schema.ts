import * as Array from 'effect/Array';
import * as Schema from 'effect/Schema';
import * as String from 'effect/String';

import { processes, processesKeys } from '#/values/processes.generated.ts';

/**
 * @description A full PEPPOL business process identifier in `<scheme>::<value>` form from the known processes table.
 *
 * @example
 *   ```ts
 *   'cenbii-procid-ubl::urn:fdc:peppol.eu:2017:poacc:billing:01:1.0';
 *   ```;
 *
 * @see {@link processes}
 */
export const PeppolProcess = /*@__PURE__*/ Schema.TemplateLiteral([/*@__PURE__*/ Schema.Literals(processesKeys), Schema.Literal('::'), Schema.String])
  .check(
    /*@__PURE__*/ Schema.makeFilter((val: string) => {
      const parts: ReadonlyArray<string | undefined> = String.split(val, '::');
      const [prefix, suffix] = parts;
      if (prefix === undefined || suffix === undefined) return false;
      const table: Readonly<Record<string, ReadonlyArray<string>>> = processes;
      const info = table[prefix];
      return info !== undefined && Array.some(info, v => v === suffix);
    })
  )
  .pipe(Schema.toStandardSchemaV1);

/**
 * @description Decoded form of {@link PeppolProcess}.
 */
export type PeppolProcess = typeof PeppolProcess.Type;

/**
 * @description A PEPPOL business process identifier key as defined by the processes codelist.
 *
 * @see {@link processes}
 */
export type PeppolProcesses = typeof PeppolProcess.Encoded;
