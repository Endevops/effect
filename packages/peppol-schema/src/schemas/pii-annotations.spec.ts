import { SchemaAST } from 'effect';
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
    for (const property of ast.propertySignatures) walk(property.type, `${path}.${String(property.name)}`, out);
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
    expect(found.filter(entry => !entry.leaf)).toEqual([]);
  });

  it('classifies contact, address, identifier and financial leaves', () => {
    expect(found.filter(entry => entry.pii === 'contact').map(entry => entry.path)).toEqual(
      expect.arrayContaining(['.name', '.telephone', '.electronicMail'])
    );
    expect(found.some(entry => entry.path.endsWith('.postalAddress.streetName') && entry.pii === 'address')).toBe(true);
    expect(found.some(entry => entry.path.endsWith('.partyLegalEntity.companyId.id') && entry.pii === 'identifier')).toBe(true);
    expect(found.some(entry => entry.path.endsWith('.endpointId.id') && entry.pii === 'identifier')).toBe(true);
    expect(found.some(entry => entry.path.endsWith('.buyerReference') && entry.pii === 'identifier')).toBe(true);
    expect(found.some(entry => entry.path.endsWith('.item.name') && entry.pii === 'identifier')).toBe(true);
    expect(found.some(entry => entry.path.endsWith('.documentCurrencyCode') && entry.pii === 'financial')).toBe(true);
    expect(found.some(entry => entry.path.endsWith('.percent') && entry.pii === 'financial')).toBe(true);
  });

  it('keeps the allowed categories only', () => {
    expect([...new Set(found.map(entry => entry.pii))].sort((a, b) => String(a).localeCompare(String(b)))).toEqual([
      'address',
      'contact',
      'financial',
      'identifier',
    ]);
  });
});
