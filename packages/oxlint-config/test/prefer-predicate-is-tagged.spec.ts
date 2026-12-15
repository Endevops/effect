import { describe } from 'vite-plus/test';

import { runRule } from './harness.ts';

const imp = `import { Predicate } from 'effect';\n`;
const comparing = (tag: string) => ({ message: new RegExp(`Comparing \`_tag\` to '${tag}'`, 'u') });
const buildsPredicate = [{ message: /builds a new predicate/u }];

describe('endevops/prefer-predicate-is-tagged', () => {
  runRule('prefer-predicate-is-tagged', {
    valid: [
      {
        name: 'allows a hoisted predicate used inside a function',
        code: `${imp}const isNotFound = Predicate.isTagged('NotFound');\nexport const check = (error: unknown) => isNotFound(error);\n`,
      },
      {
        name: 'allows a comparison against a tag held in a value',
        code: `${imp}const check = (error: { _tag: string }, tag: string) => error._tag === tag;\n`,
      },
      { name: 'allows reading `_tag` without comparing it', code: `${imp}const read = (error: { _tag: string }) => error._tag;\n` },
      {
        name: 'allows a `switch` over `_tag`',
        code: `${imp}const label = (error: { _tag: string }) => {\n  switch (error._tag) {\n    case 'NotFound':\n      return 'missing';\n    default:\n      return 'other';\n  }\n};\n`,
      },
      {
        name: 'allows `_tag` in an object literal or a schema declaration',
        code: `${imp}const notFound = { _tag: 'NotFound' };\nconst decoder = { _tag: 'MissingKey' };\n`,
      },
      {
        name: 'allows comparing another property to a literal',
        code: `${imp}const check = (error: { type: string }) => error.type === 'NotFound';\n`,
      },
      {
        name: 'allows a dynamic computed key that happens to be named `_tag`',
        code: `${imp}const check = (value: Record<string, string>, _tag: string) => value[_tag] === 'NotFound';\n`,
      },
      {
        name: 'allows the two-argument form, which cannot be hoisted',
        code: `${imp}const check = (error: unknown) => Predicate.isTagged(error, 'NotFound');\n`,
      },
      { name: 'allows a hoisted predicate declared at module scope', code: `${imp}const isNotFound = Predicate.isTagged('NotFound');\n` },
      {
        name: 'allows a hoisted predicate declared at module scope with a namespace import',
        code: `import * as Predicate from 'effect/Predicate';\nconst isNotFound = Predicate.isTagged('NotFound');\n`,
      },
      {
        name: 'allows an inline predicate whose tag is dynamic',
        code: `${imp}const check = (error: unknown, tag: string) => Predicate.isTagged(tag)(error);\n`,
      },
      {
        name: 'allows a local object named `Predicate`',
        code: `const Predicate = { isTagged: (tag: string) => (value: { _tag: string }) => value._tag === tag };\nconst check = (error: unknown) => Predicate.isTagged('NotFound')(error);\n`,
      },
      {
        name: 'allows a parameter shadowing the import',
        code: `${imp}const check = (Predicate: { isTagged: (tag: string) => (value: unknown) => boolean }) => Predicate.isTagged('NotFound');\n`,
      },
      {
        name: 'allows a same-named import from another module',
        code: `import { Predicate } from '#/predicates';\nconst check = (error: unknown) => Predicate.isTagged('NotFound')(error);\n`,
      },
    ],
    invalid: [
      {
        name: 'reports a strict tag comparison',
        code: `${imp}const check = (error: { _tag: string }) => error._tag === 'NotFound';\n`,
        errors: [comparing('NotFound')],
      },
      {
        name: 'reports a negated tag comparison',
        code: `${imp}const check = (error: { _tag: string }) => error._tag !== 'NotFound';\n`,
        errors: [comparing('NotFound')],
      },
      {
        name: 'reports a loose tag comparison',
        code: `${imp}const check = (error: { _tag: string }) => error._tag == 'NotFound';\n`,
        errors: [comparing('NotFound')],
      },
      {
        name: 'reports a tag comparison written the other way round',
        code: `${imp}const check = (error: { _tag: string }) => 'NotFound' === error._tag;\n`,
        errors: [comparing('NotFound')],
      },
      {
        name: 'reports a tag reached through a member chain',
        code: `${imp}const check = (result: { failure: { _tag: string } }) => result.failure._tag === 'NotFound';\n`,
        errors: [comparing('NotFound')],
      },
      {
        name: 'reports a tag reached through optional chaining',
        code: `${imp}const check = (result?: { failure?: { _tag: string } }) => result?.failure?._tag === 'NotFound';\n`,
        errors: [comparing('NotFound')],
      },
      {
        name: 'reports a tag reached through a computed string key',
        code: `${imp}const check = (error: { _tag: string }) => error['_tag'] === 'NotFound';\n`,
        errors: [comparing('NotFound')],
      },
      {
        name: 'reports a parenthesized tag access',
        code: `${imp}const check = (error: { _tag: string }) => (error._tag) === 'NotFound';\n`,
        errors: [comparing('NotFound')],
      },
      {
        name: 'reports a tag compared to a template literal without substitutions',
        code: `${imp}const check = (error: { _tag: string }) => error._tag === \`NotFound\`;\n`,
        errors: [comparing('NotFound')],
      },
      {
        name: 'reports a tag compared to a constant assertion',
        code: `${imp}const check = (error: { _tag: string }) => error._tag === ('NotFound' as const);\n`,
        errors: [comparing('NotFound')],
      },
      {
        name: 'reports each comparison in a chained check',
        code: `${imp}const check = (error: { _tag: string }) => error._tag === 'NotFound' || error._tag === 'Forbidden';\n`,
        errors: [comparing('NotFound'), comparing('Forbidden')],
      },
      {
        name: 'reports an inline curried predicate inside a function',
        code: `${imp}const check = (error: unknown) => Predicate.isTagged('NotFound')(error);\n`,
        errors: [{ message: /`Predicate\.isTagged\('NotFound'\)` builds a new predicate/u }],
      },
      {
        name: 'reports an inline curried predicate inside a callback',
        code: `${imp}const notFound = (errors: ReadonlyArray<unknown>) => errors.filter(Predicate.isTagged('NotFound'));\n`,
        errors: buildsPredicate,
      },
      {
        name: 'reports an inline curried predicate reached through a computed method key',
        code: `${imp}const check = (error: unknown) => Predicate['isTagged']('NotFound')(error);\n`,
        errors: buildsPredicate,
      },
      {
        name: 'reports an inline curried predicate in a nested function',
        code: `${imp}export const factory = () => () => Predicate.isTagged('NotFound');\n`,
        errors: buildsPredicate,
      },
      {
        name: 'reports the predicate through an aliased import',
        code: `import { Predicate as P } from 'effect';\nconst check = (error: unknown) => P.isTagged('NotFound')(error);\n`,
        errors: buildsPredicate,
      },
      {
        name: 'reports an inline curried predicate through a namespace import from effect/Predicate',
        code: `import * as Predicate from 'effect/Predicate';\nconst check = (error: unknown) => Predicate.isTagged('NotFound')(error);\n`,
        errors: buildsPredicate,
      },
      {
        name: 'reports the predicate through an aliased namespace import from effect/Predicate',
        code: `import * as P from 'effect/Predicate';\nconst check = (error: unknown) => P.isTagged('NotFound')(error);\n`,
        errors: buildsPredicate,
      },
    ],
  });
});
