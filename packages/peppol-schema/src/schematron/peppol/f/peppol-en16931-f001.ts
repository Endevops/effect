import * as Array from 'effect/Array';
import * as DateTime from 'effect/DateTime';
import * as Predicate from 'effect/Predicate';
import * as Schema from 'effect/Schema';

import type { PeppolDocument } from '#/schemas/peppol-document-schema.ts';
import type { SchematronRule } from '#/schematron/helpers.ts';

import { PeppolIsoDateString } from '#/schemas/peppol-iso-date-string.ts';
import { getLines, schematronRule } from '#/schematron/helpers.ts';

const rule = { id: 'PEPPOL-EN16931-F001', level: 'fatal', message: 'A date MUST be formatted YYYY-MM-DD.' } as const satisfies SchematronRule;

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const isValidDate = (value: string): boolean => DATE_REGEX.test(value) && !Number.isNaN(Date.parse(value));

const formatDate = (value: PeppolIsoDateString | DateTime.Utc | string): string => {
  if (typeof value === 'string') {
    return value;
  }
  return DateTime.formatIsoDate(value);
};
const isDate = /*@__PURE__*/ Schema.is(PeppolIsoDateString);

const collectDates = (document: PeppolDocument): Array<string> => {
  const optionalDates = Array.filter(
    [
      document.taxPointDate,
      document.invoicePeriod?.startDate,
      document.invoicePeriod?.endDate,
      document.delivery?.actualDeliveryDate,
      ...Array.flatMap(getLines(document), line => [line.invoicePeriod?.startDate, line.invoicePeriod?.endDate]),
    ],
    (date): date is NonNullable<typeof date> => date !== undefined
  );

  const dates = Array.map([document.issueDate, ...optionalDates], date => formatDate(date));
  if (Predicate.hasProperty(document, 'dueDate') && isDate(document.dueDate)) {
    dates.push(formatDate(document.dueDate));
  }
  return dates;
};

function evaluatePeppolEn16931F001(document: PeppolDocument): boolean {
  return Array.every(collectDates(document), isValidDate);
}

export const validatePeppolEn16931F001 = schematronRule(rule, evaluatePeppolEn16931F001);
