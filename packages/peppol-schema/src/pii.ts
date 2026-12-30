import * as Array from 'effect/Array';
import * as Digest from 'effect/crypto/Digest';
import * as Effect from 'effect/Effect';
import * as Function from 'effect/Function';
import * as Option from 'effect/Option';
import * as Predicate from 'effect/Predicate';
import * as Schema from 'effect/Schema';
import * as SchemaAST from 'effect/SchemaAST';
import * as EffectString from 'effect/String';

import { PeppolDocumentSchema } from '#/schemas/peppol-document-schema.ts';

const PII = 'pii';

const decodePeppolDocument = Schema.decodeEffect(PeppolDocumentSchema);
const encodePeppolDocument = Schema.encodeEffect(PeppolDocumentSchema);

const encoder = /*@__PURE__*/ new TextEncoder();

const digest = (value: string, salt: string): Effect.Effect<string, never, Digest.Digest> =>
  Effect.gen(function* () {
    const service = yield* Digest.Digest;
    const hex = yield* service.digestHex(Digest.sha256, encoder.encode(salt + value));
    return EffectString.slice(0, 12)(hex);
  });

/**
 * @description Salted, deterministic pseudonym for a redacted value: with the same salt the same input always maps to the same token, so references
 * stay consistent across documents without being guessable from a dictionary of names, emails or identifiers.
 *
 * @example
 *   ```ts
 *   const token = await Effect.runPromise(piiToken('lj@buyer.se', 'my-secret-salt').pipe(Effect.provide(Digest.layerWebCrypto))); // 'pii_4f2c1a9d2b6e'
 *   ```;
 */
export const piiToken: {
  (value: string, salt: string): Effect.Effect<string, never, Digest.Digest>;
  (salt: string): (value: string) => Effect.Effect<string, never, Digest.Digest>;
} = /*@__PURE__*/ Function.dual(2, (value: string, salt: string): Effect.Effect<string, never, Digest.Digest> =>
  Effect.map(digest(value, salt), hex => `pii_${hex}`)
);

const isLeaf = (ast: SchemaAST.AST) => !SchemaAST.isObjects(ast) && !SchemaAST.isArrays(ast) && !SchemaAST.isUnion(ast) && !SchemaAST.isSuspend(ast);

/**
 * @description Allowed values of a literal/code-list leaf, if it is one.
 */
const literalsOf = (ast: SchemaAST.AST): Option.Option<ReadonlyArray<string>> => {
  if (SchemaAST.isLiteral(ast)) return typeof ast.literal === 'string' ? Option.some([ast.literal]) : Option.none();
  if (SchemaAST.isUnion(ast)) return Option.all(Array.map(ast.types, literalsOf)).pipe(Option.map(Array.flatten));
  return Option.none();
};

const redactLeaf = (ast: SchemaAST.AST, value: unknown, salt: string): Effect.Effect<unknown, never, Digest.Digest> => {
  if (typeof value === 'string') {
    // A code list only accepts its own values: pick a valid one from the hash instead of an arbitrary token.
    return Option.match(literalsOf(ast), {
      onNone: () => piiToken(value, salt),
      onSome: literals => Effect.map(digest(value, salt), hex => literals[Number.parseInt(hex, 16) % literals.length]),
    });
  }
  return Effect.succeed(typeof value === 'number' ? 0 : value);
};

const redactObject = (
  ast: SchemaAST.Objects,
  value: Record<string, unknown>,
  salt: string
): Effect.Effect<Record<string, unknown>, never, Digest.Digest> =>
  Effect.gen(function* () {
    const redacted: Record<string, unknown> = { ...value };
    for (const property of ast.propertySignatures) {
      const name = property.name.toString();
      if (name in value) redacted[name] = yield* redact(property.type, value[name], salt);
    }
    return redacted;
  });

const redactArray = (
  ast: SchemaAST.Arrays,
  value: ReadonlyArray<unknown>,
  salt: string
): Effect.Effect<ReadonlyArray<unknown>, never, Digest.Digest> =>
  Effect.forEach(
    value,
    (item, index) => {
      const element = ast.elements[index] ?? ast.rest[0];
      return element === undefined ? Effect.succeed(item) : redact(element, item, salt);
    },
    { concurrency: 1 }
  );

const unionBranch = (ast: SchemaAST.Union, value: unknown): Option.Option<SchemaAST.AST> =>
  Array.findFirst(ast.types, type =>
    Array.isArray(value) ? SchemaAST.isArrays(type) : typeof value === 'object' ? SchemaAST.isObjects(type) : isLeaf(type)
  );

const redactScalar = (ast: SchemaAST.AST, value: unknown, salt: string): Effect.Effect<unknown, never, Digest.Digest> => {
  if (SchemaAST.isUnion(ast)) {
    return Option.match(unionBranch(ast, value), { onNone: () => Effect.succeed(value), onSome: branch => redact(branch, value, salt) });
  }
  if (SchemaAST.isSuspend(ast)) return redact(ast.thunk(), value, salt);
  return Effect.succeed(value);
};

const redactStructured = (ast: SchemaAST.AST, value: object, salt: string): Effect.Effect<unknown, never, Digest.Digest> => {
  if (SchemaAST.isArrays(ast) && Array.isArray(value)) return redactArray(ast, value, salt);
  if (SchemaAST.isObjects(ast) && Predicate.isObject(value)) return redactObject(ast, value, salt);
  return redactScalar(ast, value, salt);
};

const redact = (ast: SchemaAST.AST, value: unknown, salt: string): Effect.Effect<unknown, never, Digest.Digest> => {
  if (value === undefined || value === null) return Effect.succeed(value);
  if (typeof value === 'object') return redactStructured(ast, value, salt);
  return SchemaAST.resolve(ast)?.[PII] === undefined ? redactScalar(ast, value, salt) : redactLeaf(ast, value, salt);
};

/**
 * @description Narrows a redacted value to the schema's decoded type. `redact` walks the schema AST and replaces PII leaves only, so the result keeps
 * the shape of the original value without a runtime schema check.
 */
const isRedacted = <A>(_value: unknown): _value is A => true;

/**
 * @description Replaces every value field annotated with `pii` by a salted, deterministic pseudonym (strings) or `0` (numbers). Object and array
 * structure is preserved, so the result still decodes as the same document and the same person, address or reference always redacts to the same token
 * under the same salt.
 *
 * @example
 *   ```ts
 *   const safe = await Effect.runPromise(
 *     redactPii(PeppolInvoice, invoice, process.env.PII_SALT!).pipe(Effect.provide(Digest.layerWebCrypto))
 *   ); // contact email, names, amounts… replaced
 *   ```;
 */
export const redactPii: {
  <S extends Schema.Constraint>(schema: S, value: Schema.Schema.Type<S>, salt: string): Effect.Effect<Schema.Schema.Type<S>, never, Digest.Digest>;
  <S extends Schema.Constraint>(
    value: Schema.Schema.Type<S>,
    salt: string
  ): (schema: S) => Effect.Effect<Schema.Schema.Type<S>, never, Digest.Digest>;
} = /*@__PURE__*/ Function.dual(
  3,
  <S extends Schema.Constraint>(schema: S, value: Schema.Schema.Type<S>, salt: string): Effect.Effect<Schema.Schema.Type<S>, never, Digest.Digest> =>
    Effect.map(redact(schema.ast, value, salt), redacted => (isRedacted<Schema.Schema.Type<S>>(redacted) ? redacted : value))
);

/**
 * @description Decodes a PEPPOL XML document, applies {@link redactPii} and encodes it back to XML.
 *
 * @example
 *   ```ts
 *   const safeXml = await Effect.runPromise(redactPiiXml(xml, process.env.PII_SALT!).pipe(Effect.provide(Digest.layerWebCrypto)));
 *   ```;
 */
export const redactPiiXml: {
  (xml: string, salt: string): Effect.Effect<string, Schema.SchemaError, Digest.Digest>;
  (salt: string): (xml: string) => Effect.Effect<string, Schema.SchemaError, Digest.Digest>;
} = /*@__PURE__*/ Function.dual(2, (xml: string, salt: string): Effect.Effect<string, Schema.SchemaError, Digest.Digest> =>
  Effect.gen(function* () {
    const document = yield* decodePeppolDocument(xml);
    const redacted = yield* redactPii(PeppolDocumentSchema, document, salt);
    return yield* encodePeppolDocument(redacted);
  })
);
