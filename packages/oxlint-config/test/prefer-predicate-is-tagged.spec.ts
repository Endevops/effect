import { describe, it } from 'vite-plus/test';

import { expectClean as expectCleanWith, expectReported as expectReportedWith } from './harness.ts';

const rule = 'prefer-predicate-is-tagged';

const imp = `import { Predicate } from 'effect';\n`;

describe('endevops/prefer-predicate-is-tagged', () => {
  it('reports a strict tag comparison', () => {
    expectReportedWith(rule, `${imp}const check = (error: { _tag: string }) => error._tag === 'NotFound';\n`, /Comparing `_tag` to 'NotFound'/u);
  });

  it('reports a negated tag comparison', () => {
    expectReportedWith(rule, `${imp}const check = (error: { _tag: string }) => error._tag !== 'NotFound';\n`, /Comparing `_tag` to 'NotFound'/u);
  });

  it('reports a loose tag comparison', () => {
    expectReportedWith(rule, `${imp}const check = (error: { _tag: string }) => error._tag == 'NotFound';\n`, /Comparing `_tag` to 'NotFound'/u);
  });

  it('reports a tag comparison written the other way round', () => {
    expectReportedWith(rule, `${imp}const check = (error: { _tag: string }) => 'NotFound' === error._tag;\n`, /Comparing `_tag` to 'NotFound'/u);
  });

  it('reports a tag reached through a member chain', () => {
    expectReportedWith(
      rule,
      `${imp}const check = (result: { failure: { _tag: string } }) => result.failure._tag === 'NotFound';\n`,
      /Comparing `_tag` to 'NotFound'/u
    );
  });

  it('reports a tag reached through optional chaining', () => {
    expectReportedWith(
      rule,
      `${imp}const check = (result?: { failure?: { _tag: string } }) => result?.failure?._tag === 'NotFound';\n`,
      /Comparing `_tag` to 'NotFound'/u
    );
  });

  it('reports a tag reached through a computed string key', () => {
    expectReportedWith(rule, `${imp}const check = (error: { _tag: string }) => error['_tag'] === 'NotFound';\n`, /Comparing `_tag` to 'NotFound'/u);
  });

  it('reports a parenthesized tag access', () => {
    expectReportedWith(rule, `${imp}const check = (error: { _tag: string }) => (error._tag) === 'NotFound';\n`, /Comparing `_tag` to 'NotFound'/u);
  });

  it('reports a tag compared to a template literal without substitutions', () => {
    expectReportedWith(rule, `${imp}const check = (error: { _tag: string }) => error._tag === \`NotFound\`;\n`, /Comparing `_tag` to 'NotFound'/u);
  });

  it('reports a tag compared to a constant assertion', () => {
    expectReportedWith(
      rule,
      `${imp}const check = (error: { _tag: string }) => error._tag === ('NotFound' as const);\n`,
      /Comparing `_tag` to 'NotFound'/u
    );
  });

  it('reports each comparison in a chained check', () => {
    expectReportedWith(
      rule,
      `${imp}const check = (error: { _tag: string }) => error._tag === 'NotFound' || error._tag === 'Forbidden';\n`,
      /Comparing `_tag` to 'Forbidden'/u
    );
  });

  it('allows a hoisted predicate used inside a function', () => {
    expectCleanWith(rule, `${imp}const isNotFound = Predicate.isTagged('NotFound');\nexport const check = (error: unknown) => isNotFound(error);\n`);
  });

  it('allows a comparison against a tag held in a value', () => {
    expectCleanWith(rule, `${imp}const check = (error: { _tag: string }, tag: string) => error._tag === tag;\n`);
  });

  it('allows reading `_tag` without comparing it', () => {
    expectCleanWith(rule, `${imp}const read = (error: { _tag: string }) => error._tag;\n`);
  });

  it('allows a `switch` over `_tag`', () => {
    expectCleanWith(
      rule,
      `${imp}const label = (error: { _tag: string }) => {\n  switch (error._tag) {\n    case 'NotFound':\n      return 'missing';\n    default:\n      return 'other';\n  }\n};\n`
    );
  });

  it('allows `_tag` in an object literal or a schema declaration', () => {
    expectCleanWith(rule, `${imp}const notFound = { _tag: 'NotFound' };\nconst decoder = { _tag: 'MissingKey' };\n`);
  });

  it('allows comparing another property to a literal', () => {
    expectCleanWith(rule, `${imp}const check = (error: { type: string }) => error.type === 'NotFound';\n`);
  });

  it('allows a dynamic computed key that happens to be named `_tag`', () => {
    expectCleanWith(rule, `${imp}const check = (value: Record<string, string>, _tag: string) => value[_tag] === 'NotFound';\n`);
  });

  it('allows the two-argument form, which cannot be hoisted', () => {
    expectCleanWith(rule, `${imp}const check = (error: unknown) => Predicate.isTagged(error, 'NotFound');\n`);
  });

  it('allows a hoisted predicate declared at module scope', () => {
    expectCleanWith(rule, `${imp}const isNotFound = Predicate.isTagged('NotFound');\n`);
  });

  it('reports an inline curried predicate inside a function', () => {
    expectReportedWith(
      rule,
      `${imp}const check = (error: unknown) => Predicate.isTagged('NotFound')(error);\n`,
      /`Predicate\.isTagged\('NotFound'\)` builds a new predicate/u
    );
  });

  it('reports an inline curried predicate inside a callback', () => {
    expectReportedWith(
      rule,
      `${imp}const notFound = (errors: ReadonlyArray<unknown>) => errors.filter(Predicate.isTagged('NotFound'));\n`,
      /builds a new predicate/u
    );
  });

  it('reports an inline curried predicate reached through a computed method key', () => {
    expectReportedWith(rule, `${imp}const check = (error: unknown) => Predicate['isTagged']('NotFound')(error);\n`, /builds a new predicate/u);
  });

  it('reports an inline curried predicate in a nested function', () => {
    expectReportedWith(rule, `${imp}export const factory = () => () => Predicate.isTagged('NotFound');\n`, /builds a new predicate/u);
  });

  it('allows an inline predicate whose tag is dynamic', () => {
    expectCleanWith(rule, `${imp}const check = (error: unknown, tag: string) => Predicate.isTagged(tag)(error);\n`);
  });

  it('reports the predicate through an aliased import', () => {
    expectReportedWith(
      rule,
      `import { Predicate as P } from 'effect';\nconst check = (error: unknown) => P.isTagged('NotFound')(error);\n`,
      /builds a new predicate/u
    );
  });

  it('allows a local object named `Predicate`', () => {
    expectCleanWith(
      rule,
      `const Predicate = { isTagged: (tag: string) => (value: { _tag: string }) => value._tag === tag };\nconst check = (error: unknown) => Predicate.isTagged('NotFound')(error);\n`
    );
  });

  it('allows a parameter shadowing the import', () => {
    expectCleanWith(
      rule,
      `${imp}const check = (Predicate: { isTagged: (tag: string) => (value: unknown) => boolean }) => Predicate.isTagged('NotFound');\n`
    );
  });

  it('allows a same-named import from another module', () => {
    expectCleanWith(rule, `import { Predicate } from '#/predicates';\nconst check = (error: unknown) => Predicate.isTagged('NotFound')(error);\n`);
  });
});
