import { describe, it } from 'vite-plus/test';

import { expectClean as expectCleanWith, expectReported as expectReportedWith } from './harness.ts';

const rule = 'no-unnecessary-helper';

describe('endevops/no-unnecessary-helper', () => {
  it('reports a single-use arrow that only re-exposes a property', () => {
    expectReportedWith(
      rule,
      `
      const isActive = (user: { active: boolean }) => user.active;

      export const render = (user: { active: boolean }) => (isActive(user) ? 'yes' : 'no');
    `,
      /isActive.*only re-exposes `user\.active`/s
    );
  });

  it('reports a single-use function declaration that only re-exposes a property', () => {
    expectReportedWith(
      rule,
      `
      function getName(user: { name: string }) {
        return user.name;
      }

      export const label = (user: { name: string }) => getName(user);
    `,
      /getName.*only re-exposes `user\.name`/s
    );
  });

  it('reports a single-use arrow with a block body and a single return', () => {
    expectReportedWith(
      rule,
      `
      const getCity = (user: { city: string }) => {
        return user.city;
      };

      export const city = (user: { city: string }) => getCity(user);
    `,
      /getCity/
    );
  });

  it('reports a pure forwarding wrapper', () => {
    expectReportedWith(
      rule,
      `
      const getUser = (id: string) => fetchUser(id);

      export const profile = (id: string) => getUser(id);
    `,
      /getUser.*only forwards its arguments to `fetchUser`/s
    );
  });

  it('reports a function declaration that forwards to a method', () => {
    expectReportedWith(
      rule,
      `
      function findUser(id: string) {
        return repository.findById(id);
      }

      export const load = (id: string) => findUser(id);
    `,
      /findUser.*only forwards its arguments to `repository\.findById`/s
    );
  });

  it('reports a helper used once from a nested closure', () => {
    expectReportedWith(
      rule,
      `
      export const make = (user: { name: string }) => {
        const getName = (value: { name: string }) => value.name;
        return () => getName(user);
      };
    `,
      /getName.*only re-exposes `value\.name`/s
    );
  });

  it('reports an optional property chain', () => {
    expectReportedWith(
      rule,
      `
      const getName = (user?: { name: string }) => user?.name;

      export const label = (user?: { name: string }) => getName(user);
    `,
      /getName/
    );
  });

  it('reports a helper whose call site passes type arguments', () => {
    expectReportedWith(
      rule,
      `
      const getUser = (id: string) => fetchUser(id);

      export const profile = (id: string) => getUser<string>(id);
    `,
      /getUser.*only forwards its arguments to `fetchUser`/s
    );
  });

  it('does not report an overloaded function', () => {
    expectCleanWith(
      rule,
      `
      function format(value: string): string;
      function format(value: number): string;
      function format(value: string | number) {
        return String(value);
      }

      export const label = (value: string) => format(value);
    `
    );
  });

  it('does not report a helper with more than one call site', () => {
    expectCleanWith(
      rule,
      `
      const getName = (user: { name: string }) => user.name;

      export const label = (user: { name: string }) => getName(user);
      export const title = (user: { name: string }) => getName(user);
    `
    );
  });

  it('does not report a helper that does meaningful work', () => {
    expectCleanWith(
      rule,
      `
      const normalize = (user: { name: string }) => {
        const name = user.name.trim();
        if (name.length === 0) throw new Error('missing name');
        return name.toLowerCase();
      };

      export const label = (user: { name: string }) => normalize(user);
    `
    );
  });

  it('does not report a helper that transforms its argument', () => {
    expectCleanWith(
      rule,
      `
      const double = (value: number) => value * 2;

      export const compute = (value: number) => double(value);
    `
    );
  });

  it('does not report exported helpers', () => {
    expectCleanWith(
      rule,
      `
      export const getName = (user: { name: string }) => user.name;
    `
    );
    expectCleanWith(
      rule,
      `
      const getName = (user: { name: string }) => user.name;
      export { getName };
    `
    );
    expectCleanWith(
      rule,
      `
      export function getName(user: { name: string }) {
        return user.name;
      }
    `
    );
  });

  it('does not report functions handed over as callbacks', () => {
    expectCleanWith(
      rule,
      `
      const getName = (user: { name: string }) => user.name;

      export const names = (users: { name: string }[]) => users.map(getName);
    `
    );
    expectCleanWith(
      rule,
      `
      const getValue = (event: { value: string }) => event.value;

      export const onChange = (handler: (event: { value: string }) => string) => handler;
      export const pick = getValue;
    `
    );
  });

  it('does not report recursive helpers', () => {
    expectCleanWith(
      rule,
      `
      const depth = (node: { child?: unknown }): number => (node.child === undefined ? 0 : depth(node.child as { child?: unknown }) + 1);

      export const size = (node: { child?: unknown }) => depth(node);
    `
    );
    expectCleanWith(
      rule,
      `
      function depth(node: { child?: { child?: unknown } }): number {
        return node.child === undefined ? 0 : depth(node.child) + 1;
      }

      export const size = (node: { child?: { child?: unknown } }) => depth(node);
    `
    );
  });

  it('does not report destructured or defaulted parameters', () => {
    expectCleanWith(
      rule,
      `
      const getName = ({ name }: { name: string }) => name;

      export const label = (user: { name: string }) => getName(user);
    `
    );
    expectCleanWith(
      rule,
      `
      const getName = (user: { name: string } = { name: 'anonymous' }) => user.name;

      export const label = (user: { name: string }) => getName(user);
    `
    );
    expectCleanWith(
      rule,
      `
      const getName = (...users: { name: string }[]) => users[0]?.name;

      export const label = (user: { name: string }) => getName(user);
    `
    );
  });

  it('does not report async helpers', () => {
    expectCleanWith(
      rule,
      `
      const getUser = async (id: string) => fetchUser(id);

      export const profile = async (id: string) => getUser(id);
    `
    );
  });

  it('does not report thunks that defer evaluation', () => {
    expectCleanWith(
      rule,
      `
      const loadUser = () => fetchUser('me');

      export const lazy = () => loadUser();
    `
    );
  });

  it('does not report a body that reads a computed key', () => {
    expectCleanWith(
      rule,
      `
      const getField = (user: { name: string }, key: string) => user[key as 'name'];

      export const label = (user: { name: string }) => getField(user, 'name');
    `
    );
  });

  it('does not report components or hooks', () => {
    expectCleanWith(
      rule,
      `
      const UserName = (user: { name: string }) => user.name;

      export const render = (user: { name: string }) => UserName(user);
    `
    );
    expectCleanWith(
      rule,
      `
      const useUserName = (user: { name: string }) => user.name;

      export const label = (user: { name: string }) => useUserName(user);
    `
    );
  });

  it('does not report helpers with an explanatory comment', () => {
    expectCleanWith(
      rule,
      `
      // Belgian invoices are addressed by the enterprise number.
      const getName = (user: { name: string }) => user.name;

      export const label = (user: { name: string }) => getName(user);
    `
    );
  });

  it('does not report a reassigned binding', () => {
    expectCleanWith(
      rule,
      `
      function getName(user: { name: string }) {
        return user.name;
      }

      getName = (user: { name: string }) => user.name;

      export const label = (user: { name: string }) => getName(user);
    `
    );
  });

  it('does not report when the call site passes more arguments than the helper declares', () => {
    expectCleanWith(
      rule,
      `
      const getName = (user: { name: string }) => user.name;
      const users = [{ name: 'a' }, { name: 'b' }];

      export const label = (getName as (user: { name: string }, index: number) => string)(users[0] as { name: string }, 1);
    `
    );
  });

  it('reports inside test files', () => {
    expectReportedWith(
      rule,
      `
      const getName = (user: { name: string }) => user.name;

      describe('getName', () => {
        it('reads the name', () => {
          getName({ name: 'a' });
        });
      });
    `,
      /getName.*only re-exposes `user\.name`/s,
      'fixture.spec.ts'
    );
  });
});
