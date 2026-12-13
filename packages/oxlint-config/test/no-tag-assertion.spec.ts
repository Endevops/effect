import { describe, it } from 'vite-plus/test';

import { expectClean as expectCleanWith, expectReported as expectReportedWith } from './harness.ts';

const rule = 'no-tag-assertion';

describe('endevops/no-tag-assertion', () => {
  it('reports a toBe assertion on `_tag`', () => {
    expectReportedWith(
      rule,
      `const check = (result: { failure: { _tag: string } }) => expect(result.failure._tag).toBe('NotFound');\n`,
      /`_tag` asserted through a matcher/u
    );
  });

  it('reports a toEqual assertion on `_tag`', () => {
    expectReportedWith(rule, `expect(error._tag).toEqual('ConfirmResetPasswordError');\n`, /Predicate\.isTagged\('ConfirmResetPasswordError'\)/u);
  });

  it('reports a toStrictEqual assertion on `_tag`', () => {
    expectReportedWith(rule, `expect(error.reason._tag).toStrictEqual('UserSchemaError');\n`, /Predicate\.isTagged\('UserSchemaError'\)/u);
  });

  it('reports a tag reached through a computed string key', () => {
    expectReportedWith(rule, `expect(value['_tag']).toEqual('ServiceGroupNotFound');\n`, /Predicate\.isTagged\('ServiceGroupNotFound'\)/u);
  });

  it('reports a tag reached through optional chaining', () => {
    expectReportedWith(rule, `expect(result?.failure?._tag).toBe('NotFound');\n`, /Predicate\.isTagged\('NotFound'\)/u);
  });

  it('reports a tag compared against a template literal without substitutions', () => {
    expectReportedWith(rule, `expect(error._tag).toBe(\`Die\`);\n`, /Predicate\.isTagged\('Die'\)/u);
  });

  it('reports the guarded Result failure shape', () => {
    expectReportedWith(
      rule,
      `expect(Result.isFailure(result) && result.failure.reason._tag).toEqual('PeppolRegistrationAlreadyRegistered');\n`,
      /Predicate\.isTagged\('PeppolRegistrationAlreadyRegistered'\)/u
    );
  });

  it('reports an assertion that carries a message argument', () => {
    expectReportedWith(rule, `expect(result.failure._tag, 'the failure tag').toBe('ForbiddenError');\n`, /Predicate\.isTagged\('ForbiddenError'\)/u);
  });

  it('allows an assertion on a hoisted predicate', () => {
    expectCleanWith(
      rule,
      `
      import { Predicate } from 'effect';

      const isNotFound = Predicate.isTagged('NotFound');

      expect(isNotFound(result.failure)).toBe(true);
    `
    );
  });

  it('allows an assertion on the Result without reading `_tag`', () => {
    expectCleanWith(rule, `expect(Result.isFailure(result)).toBe(true);\n`);
  });

  it('allows a tag held in a value', () => {
    expectCleanWith(rule, `expect(error._tag).toEqual(expectedTag);\n`);
  });

  it('allows other matchers that the tag alone cannot express', () => {
    expectCleanWith(rule, `expect(error._tag).toBeDefined();\nexpect(error._tag).toMatch(/Error$/);\n`);
  });

  it('allows an assertion on another property', () => {
    expectCleanWith(rule, `expect(error.name).toBe('NotFound');\n`);
  });

  it('allows an object that merely contains a `_tag` key', () => {
    expectCleanWith(rule, `expect(error).toEqual({ _tag: 'NotFound', message: 'missing' });\n`);
  });

  it('allows a negated matcher', () => {
    expectCleanWith(rule, `expect(error._tag).not.toBe('NotFound');\n`);
  });
});
