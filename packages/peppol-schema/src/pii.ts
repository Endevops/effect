import { Schema, SchemaAST } from 'effect';
import { createHash } from 'node:crypto';

import { PeppolDocumentSchema } from '#/schemas/peppol-document-schema.ts';

const PII = 'pii';

const digest = (value: string, salt: string): string => createHash('sha256').update(salt).update(value).digest('hex').slice(0, 12);

/**
 * @description Salted, deterministic pseudonym for a redacted value: with the same salt the same input always maps to the same token, so references
 * stay consistent across documents without being guessable from a dictionary of names, emails or identifiers.
 *
 * @example
 *   ```ts
 *   piiToken('lj@buyer.se', 'my-secret-salt'); // 'pii_4f2c1a9d2b6e'
 *   ```;
 */
export const piiToken = (value: string, salt: string): string => `pii_${digest(value, salt)}`;

const isLeaf = (ast: SchemaAST.AST) => !SchemaAST.isObjects(ast) && !SchemaAST.isArrays(ast) && !SchemaAST.isUnion(ast) && !SchemaAST.isSuspend(ast);

/**
 * @description Allowed values of a literal/code-list leaf, if it is one.
 */
const literalsOf = (ast: SchemaAST.AST): ReadonlyArray<string> | undefined => {
  if (SchemaAST.isLiteral(ast)) return typeof ast.literal === 'string' ? [ast.literal] : undefined;
  if (SchemaAST.isUnion(ast)) {
    const members = ast.types.map(literalsOf);
    return members.every((member): member is ReadonlyArray<string> => member !== undefined) ? members.flat() : undefined;
  }
  return undefined;
};

const redactLeaf = (ast: SchemaAST.AST, value: unknown, salt: string) => {
  if (typeof value === 'string') {
    const literals = literalsOf(ast);
    // A code list only accepts its own values: pick a valid one from the hash instead of an arbitrary token.
    return literals === undefined ? piiToken(value, salt) : literals[parseInt(digest(value, salt), 16) % literals.length];
  }
  if (typeof value === 'number') return 0;
  return value;
};

const redactObject = (ast: SchemaAST.Objects, value: Record<string, unknown>, salt: string) => {
  const redacted: Record<string, unknown> = { ...value };
  for (const property of ast.propertySignatures) {
    const name = String(property.name);
    if (name in value) redacted[name] = redact(property.type, value[name], salt);
  }
  return redacted;
};

const redactArray = (ast: SchemaAST.Arrays, value: ReadonlyArray<unknown>, salt: string) =>
  value.map((item, index) => redact(ast.elements[index] ?? ast.rest[0]!, item, salt));

const unionBranch = (ast: SchemaAST.Union, value: unknown) =>
  ast.types.find(type => (Array.isArray(value) ? SchemaAST.isArrays(type) : typeof value === 'object' ? SchemaAST.isObjects(type) : isLeaf(type)));

const redactScalar = (ast: SchemaAST.AST, value: unknown, salt: string): unknown => {
  if (SchemaAST.isUnion(ast)) {
    const branch = unionBranch(ast, value);
    return branch === undefined ? value : redact(branch, value, salt);
  }
  if (SchemaAST.isSuspend(ast)) return redact(ast.thunk(), value, salt);
  return value;
};

const redactStructured = (ast: SchemaAST.AST, value: object, salt: string): unknown => {
  if (SchemaAST.isArrays(ast) && Array.isArray(value)) return redactArray(ast, value, salt);
  if (SchemaAST.isObjects(ast)) return redactObject(ast, value as Record<string, unknown>, salt);
  return redactScalar(ast, value, salt);
};

const redact = (ast: SchemaAST.AST, value: unknown, salt: string): unknown => {
  if (value === undefined || value === null) return value;
  if (typeof value === 'object') return redactStructured(ast, value, salt);
  return SchemaAST.resolve(ast)?.[PII] === undefined ? redactScalar(ast, value, salt) : redactLeaf(ast, value, salt);
};

/**
 * @description Replaces every value field annotated with `pii` by a salted, deterministic pseudonym (strings) or `0` (numbers). Object and array
 * structure is preserved, so the result still decodes as the same document and the same person, address or reference always redacts to the same token
 * under the same salt.
 *
 * @example
 *   ```ts
 *   const safe = redactPii(PeppolInvoice, invoice, process.env.PII_SALT!); // contact email, names, amounts… replaced
 *   ```;
 */
export const redactPii = <S extends Schema.Constraint>(schema: S, value: Schema.Schema.Type<S>, salt: string): Schema.Schema.Type<S> =>
  redact(schema.ast, value, salt) as Schema.Schema.Type<S>;

/**
 * @description Decodes a PEPPOL XML document, applies {@link redactPii} and encodes it back to XML.
 *
 * @example
 *   ```ts
 *   const safeXml = redactPiiXml(xml, process.env.PII_SALT!);
 *   ```;
 */
export const redactPiiXml = (xml: string, salt: string): string =>
  Schema.encodeSync(PeppolDocumentSchema)(redactPii(PeppolDocumentSchema, Schema.decodeUnknownSync(PeppolDocumentSchema)(xml), salt));
