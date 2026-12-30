import * as Schema from 'effect/Schema';
import * as SchemaGetter from 'effect/SchemaGetter';

export const StringIdentifierSchema = <
  S extends Schema.Struct<{ id: Schema.String; schemeId: Schema.optional<Scheme> }>,
  Scheme extends Schema.Constraint,
>(
  schema: S
) =>
  Schema.Union([
    schema,
    Schema.String.pipe(Schema.decodeTo(schema, { encode: SchemaGetter.forbiddenEncoding, decode: SchemaGetter.transform(value => ({ id: value })) })),
  ]);
