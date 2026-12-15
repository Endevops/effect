import { describe } from 'vite-plus/test';

import { runRule } from './harness.ts';

describe('endevops/no-tag-assertion', () => {
  runRule('no-tag-assertion', {
    valid: [
      {
        name: 'allows an assertion on a hoisted predicate',
        code: `
      import { Predicate } from 'effect';

      const isNotFound = Predicate.isTagged('NotFound');

      expect(isNotFound(result.failure)).toBe(true);
    `,
      },
      { name: 'allows an assertion on the Result without reading `_tag`', code: `expect(Result.isFailure(result)).toBe(true);\n` },
      { name: 'allows a tag held in a value', code: `expect(error._tag).toEqual(expectedTag);\n` },
      {
        name: 'allows other matchers that the tag alone cannot express',
        code: `expect(error._tag).toBeDefined();\nexpect(error._tag).toMatch(/Error$/);\n`,
      },
      { name: 'allows an assertion on another property', code: `expect(error.name).toBe('NotFound');\n` },
      { name: 'allows an object that merely contains a `_tag` key', code: `expect(error).toEqual({ _tag: 'NotFound', message: 'missing' });\n` },
      { name: 'allows a negated matcher', code: `expect(error._tag).not.toBe('NotFound');\n` },
    ],
    invalid: [
      {
        name: 'reports a toBe assertion on `_tag`',
        code: `const check = (result: { failure: { _tag: string } }) => expect(result.failure._tag).toBe('NotFound');\n`,
        errors: [{ message: /`_tag` asserted through a matcher/u }],
      },
      {
        name: 'reports a toEqual assertion on `_tag`',
        code: `expect(error._tag).toEqual('ConfirmResetPasswordError');\n`,
        errors: [{ message: /Predicate\.isTagged\('ConfirmResetPasswordError'\)/u }],
      },
      {
        name: 'reports a toStrictEqual assertion on `_tag`',
        code: `expect(error.reason._tag).toStrictEqual('UserSchemaError');\n`,
        errors: [{ message: /Predicate\.isTagged\('UserSchemaError'\)/u }],
      },
      {
        name: 'reports a tag reached through a computed string key',
        code: `expect(value['_tag']).toEqual('ServiceGroupNotFound');\n`,
        errors: [{ message: /Predicate\.isTagged\('ServiceGroupNotFound'\)/u }],
      },
      {
        name: 'reports a tag reached through optional chaining',
        code: `expect(result?.failure?._tag).toBe('NotFound');\n`,
        errors: [{ message: /Predicate\.isTagged\('NotFound'\)/u }],
      },
      {
        name: 'reports a tag compared against a template literal without substitutions',
        code: `expect(error._tag).toBe(\`Die\`);\n`,
        errors: [{ message: /Predicate\.isTagged\('Die'\)/u }],
      },
      {
        name: 'reports the guarded Result failure shape',
        code: `expect(Result.isFailure(result) && result.failure.reason._tag).toEqual('PeppolRegistrationAlreadyRegistered');\n`,
        errors: [{ message: /Predicate\.isTagged\('PeppolRegistrationAlreadyRegistered'\)/u }],
      },
      {
        name: 'reports an assertion that carries a message argument',
        code: `expect(result.failure._tag, 'the failure tag').toBe('ForbiddenError');\n`,
        errors: [{ message: /Predicate\.isTagged\('ForbiddenError'\)/u }],
      },
    ],
  });
});
