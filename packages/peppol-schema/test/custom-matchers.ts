import { XMLParser } from '@nodable/flexible-xml-parser';
import * as Array from 'effect/Array';
import * as Predicate from 'effect/Predicate';
import * as Record from 'effect/Record';
import * as String from 'effect/String';
import { expect } from 'vite-plus/test';

const parseXML = function (content: string | Buffer) {
  const parser = new XMLParser({ attributes: { booleanType: 'allow', prefix: '@' }, skip: { attributes: false } });
  return parser.parse(content);
};

declare module 'vite-plus/test' {
  interface Matchers<R extends void | Promise<void> = void | Promise<void>, T = unknown> {
    /**
     * @description Check if the actual XML matches the expected XML.
     *
     * @param expected
     */
    toMatchXML(expected: string): R;
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

function removeUncesessaryAttributes(obj: Record<string, unknown>) {
  for (const key of Array.filter(Record.keys(obj), key => String.startsWith('@')(key))) {
    delete obj[key];
  }
}

const ROOT_ELEMENTS = ['Invoice', 'CreditNote', 'ApplicationResponse'] as const;

function stripRootAttributes(expectedXML: unknown, root: (typeof ROOT_ELEMENTS)[number]) {
  if (Predicate.hasProperty(root)(expectedXML) && isRecord(expectedXML[root])) {
    removeUncesessaryAttributes(expectedXML[root]);
  }
}

expect.extend({
  toMatchXML(actual: string, expected: string) {
    const { isNot } = this;
    const actualXML = parseXML(actual);
    const expectedXML = parseXML(expected);

    for (const root of ROOT_ELEMENTS) {
      stripRootAttributes(expectedXML, root);
    }

    let pass: boolean;
    // Leverage the existing toMatchObject() behaviour to do the deep matching
    try {
      expect(expectedXML).toMatchObject(expect.objectContaining(actualXML));
      pass = true;
    } catch {
      pass = false;
    }

    return { actual: expectedXML, expected: actualXML, message: () => `the expected XML does${isNot ? ' not ' : ' '}match the actual XML`, pass };
  },
});
