import * as DateTime from 'effect/DateTime';
import * as Schema from 'effect/Schema';
import * as SchemaGetter from 'effect/SchemaGetter';

import { opaque } from '#/schemas/utils/opaque.ts';

/**
 * @description ISO 8601 calendar date string (`YYYY-MM-DD`). Effect port of `dateOnly` (`z.iso.date()`): keeps the value as a plain string and only
 * validates the shape — no `Date` conversion.
 *
 * @format date
 *
 * @see PEPPOL-EN16931-F001: A date MUST be formatted YYYY-MM-DD.
 */
export class PeppolIsoDateString extends opaque<PeppolIsoDateString>()(
  /*@__PURE__*/ Schema.String.check(/*@__PURE__*/ Schema.isPattern(/^\d{4}-\d{2}-\d{2}Z?$/)).pipe(
    /*@__PURE__*/ Schema.decodeTo(Schema.DateTimeUtc, {
      decode: /*@__PURE__*/ SchemaGetter.dateTimeUtcFromInput().pipe(SchemaGetter.map(DateTime.removeTime)),
      encode: /*@__PURE__*/ SchemaGetter.transform(DateTime.formatIsoDate),
    }),
    Schema.toStandardSchemaV1
  )
) {}
