import { describe, expect, it } from 'vite-plus/test';

import { creditNoteTypeCodesKeys } from '#/values/credit-notes-type-codes.generated.ts';

import { getCreditNoteTypeCodeDescription } from './get-credit-note-type-code-description.ts';

describe('getCreditNoteTypeCodeDescription', () => {
  it.each(creditNoteTypeCodesKeys)('returns the description for a valid credit note type code (%s)', code => {
    expect(getCreditNoteTypeCodeDescription(code as never)).toBeTruthy();
  });
});
