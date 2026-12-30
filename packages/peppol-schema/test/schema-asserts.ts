import type * as SchemaAST from 'effect/SchemaAST';

import * as Function from 'effect/Function';
import * as Schema from 'effect/Schema';
import * as TestSchema from 'effect/testing/TestSchema';

export type DecodingOptions = { readonly parseOptions?: SchemaAST.ParseOptions | undefined };

export type DecodingAsserts = {
  readonly fail: (input: unknown, message: string) => Promise<void>;
  readonly succeed: (input: unknown, expected?: unknown) => Promise<void>;
};

const makeDecodingAsserts = <S extends Schema.ConstraintDecoder<unknown>>(schema: S, options?: DecodingOptions): DecodingAsserts => {
  const base = new TestSchema.Decoding(schema, options);
  return {
    fail: (input, message) => base.fail(input, message),
    succeed: (input, expected) => (expected === undefined ? base.succeed(input) : base.succeed(input, expected)),
  };
};

/**
 * @description `TestSchema.Asserts(schema).decoding()` with plain expected values. A schema's decoded `Type` is nominal: the code-list value schemas
 * are branded, so `expected` would have to be built with `Schema.brand` values even though the decoded runtime value is a plain string or object.
 * Tests assert on the plain shape, so this accepts the unbranded expectation. Use this only in tests. Production schemas keep their brands.
 */
export const decoding: {
  <S extends Schema.ConstraintDecoder<unknown>>(schema: S, options?: DecodingOptions): DecodingAsserts;
  (options?: DecodingOptions): <S extends Schema.ConstraintDecoder<unknown>>(schema: S) => DecodingAsserts;
} = /*@__PURE__*/ Function.dual<
  (options?: DecodingOptions) => <S extends Schema.ConstraintDecoder<unknown>>(schema: S) => DecodingAsserts,
  <S extends Schema.ConstraintDecoder<unknown>>(schema: S, options?: DecodingOptions) => DecodingAsserts
>(
  args => Schema.isSchema(args[0]),
  (schema, options) => makeDecodingAsserts(schema, options)
);
