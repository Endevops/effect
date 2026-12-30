import * as Array from 'effect/Array';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { schematronRule } from '#/schematron/helpers.ts';
import { mimeCodesKeys } from '#/values/mime-codes.generated.ts';

const mimeCodesKeysSet: ReadonlySet<string> = /*@__PURE__*/ new Set(mimeCodesKeys);

const rule = {
  id: 'PEPPOL-EN16931-CL001',
  level: 'fatal',
  message: 'Mime code must be according to subset of IANA code list.',
} as const satisfies SchematronRule;

function evaluatePeppolEn16931CL001(document: PeppolDocument): boolean {
  const mimeCodes = Array.flatMap(document.additionalDocumentReferences ?? [], ref => {
    const binary = ref.attachment?.embeddedDocumentBinaryObject;
    return binary !== undefined ? [binary.mimeCode] : [];
  });
  const passed = Array.every(mimeCodes, code => mimeCodesKeysSet.has(code));
  return passed;
}

export const validatePeppolEn16931CL001 = schematronRule(rule, evaluatePeppolEn16931CL001);
