import * as Array from 'effect/Array';
import * as Order from 'effect/Order';
import * as SchemaAST from 'effect/SchemaAST';
import * as String from 'effect/String';
import { describe, expect, it } from 'vite-plus/test';

import { PeppolContact } from '#/schemas/fields/peppol-contact-schema.ts';
import { PeppolCreditNote } from '#/schemas/peppol-credit-note-schema.ts';
import { PeppolInvoiceResponse } from '#/schemas/peppol-invoice-response-schema.ts';
import { PeppolInvoice } from '#/schemas/peppol-invoice-schema.ts';
import { PeppolMessageLevelResponse } from '#/schemas/peppol-message-level-response-schema.ts';

type Annotated = { path: string; pii: unknown; leaf: boolean };

const walk = (ast: SchemaAST.AST, path: string, out: Array<Annotated>) => {
  const pii = SchemaAST.resolve(ast)?.['pii'] as unknown;
  if (pii !== undefined) out.push({ path, pii, leaf: !SchemaAST.isObjects(ast) && !SchemaAST.isArrays(ast) });
  if (SchemaAST.isObjects(ast)) {
    for (const property of ast.propertySignatures) walk(property.type, `${path}.${property.name.toString()}`, out);
  } else if (SchemaAST.isArrays(ast)) {
    for (const element of [...ast.elements, ...ast.rest]) walk(element, `${path}[]`, out);
  } else if (SchemaAST.isUnion(ast)) {
    for (const type of ast.types) walk(type, path, out);
  } else if (SchemaAST.isSuspend(ast)) {
    walk(ast.thunk(), path, out);
  }
};

const annotate = (...schemas: ReadonlyArray<SchemaAST.AST>) => {
  const found: Array<Annotated> = [];
  for (const schema of schemas) walk(schema, '', found);
  return found;
};

describe('pii annotations', () => {
  const found = annotate(PeppolContact.ast, PeppolInvoice.ast, PeppolCreditNote.ast, PeppolInvoiceResponse.ast, PeppolMessageLevelResponse.ast);

  it('marks only leaf value fields, never objects or arrays', () => {
    expect(Array.filter(found, entry => !entry.leaf)).toEqual([]);
  });

  it('classifies contact, address, identifier and financial leaves', () => {
    expect(
      Array.map(
        Array.filter(found, entry => entry.pii === 'contact'),
        entry => entry.path
      )
    ).toEqual(expect.arrayContaining(['.name', '.telephone', '.electronicMail']));
    expect(Array.some(found, entry => String.endsWith('.postalAddress.streetName')(entry.path) && entry.pii === 'address')).toBe(true);
    expect(Array.some(found, entry => String.endsWith('.partyLegalEntity.companyId.id')(entry.path) && entry.pii === 'identifier')).toBe(true);
    expect(Array.some(found, entry => String.endsWith('.endpointId.id')(entry.path) && entry.pii === 'identifier')).toBe(true);
    expect(Array.some(found, entry => String.endsWith('.buyerReference')(entry.path) && entry.pii === 'identifier')).toBe(true);
    expect(Array.some(found, entry => String.endsWith('.item.name')(entry.path) && entry.pii === 'identifier')).toBe(true);
    expect(Array.some(found, entry => String.endsWith('.documentCurrencyCode')(entry.path) && entry.pii === 'financial')).toBe(true);
    expect(Array.some(found, entry => String.endsWith('.percent')(entry.path) && entry.pii === 'financial')).toBe(true);
  });

  it('keeps the allowed categories only', () => {
    expect(Array.sort(Array.dedupe(Array.map(found, entry => globalThis.String(entry.pii))), Order.String)).toEqual([
      'address',
      'contact',
      'financial',
      'identifier',
    ]);
  });
});
