import { describe } from 'vite-plus/test';

import { runRule } from './harness.ts';

describe('endevops/no-unnecessary-helper', () => {
  runRule('no-unnecessary-helper', {
    valid: [
      {
        name: 'does not report an overloaded function',
        code: `
      function format(value: string): string;
      function format(value: number): string;
      function format(value: string | number) {
        return String(value);
      }

      export const label = (value: string) => format(value);
    `,
      },
      {
        name: 'does not report a helper with more than one call site',
        code: `
      const getName = (user: { name: string }) => user.name;

      export const label = (user: { name: string }) => getName(user);
      export const title = (user: { name: string }) => getName(user);
    `,
      },
      {
        name: 'does not report a helper that does meaningful work',
        code: `
      const normalize = (user: { name: string }) => {
        const name = user.name.trim();
        if (name.length === 0) throw new Error('missing name');
        return name.toLowerCase();
      };

      export const label = (user: { name: string }) => normalize(user);
    `,
      },
      {
        name: 'does not report a helper that transforms its argument',
        code: `
      const double = (value: number) => value * 2;

      export const compute = (value: number) => double(value);
    `,
      },
      {
        name: 'does not report an exported arrow helper',
        code: `
      export const getName = (user: { name: string }) => user.name;
    `,
      },
      {
        name: 'does not report a helper exported after declaration',
        code: `
      const getName = (user: { name: string }) => user.name;
      export { getName };
    `,
      },
      {
        name: 'does not report an exported function helper',
        code: `
      export function getName(user: { name: string }) {
        return user.name;
      }
    `,
      },
      {
        name: 'does not report functions handed over as callbacks',
        code: `
      const getName = (user: { name: string }) => user.name;

      export const names = (users: { name: string }[]) => users.map(getName);
    `,
      },
      {
        name: 'does not report a helper assigned as a value',
        code: `
      const getValue = (event: { value: string }) => event.value;

      export const onChange = (handler: (event: { value: string }) => string) => handler;
      export const pick = getValue;
    `,
      },
      {
        name: 'does not report a recursive arrow helper',
        code: `
      const depth = (node: { child?: unknown }): number => (node.child === undefined ? 0 : depth(node.child as { child?: unknown }) + 1);

      export const size = (node: { child?: unknown }) => depth(node);
    `,
      },
      {
        name: 'does not report a recursive function helper',
        code: `
      function depth(node: { child?: { child?: unknown } }): number {
        return node.child === undefined ? 0 : depth(node.child) + 1;
      }

      export const size = (node: { child?: { child?: unknown } }) => depth(node);
    `,
      },
      {
        name: 'does not report a destructured parameter',
        code: `
      const getName = ({ name }: { name: string }) => name;

      export const label = (user: { name: string }) => getName(user);
    `,
      },
      {
        name: 'does not report a defaulted parameter',
        code: `
      const getName = (user: { name: string } = { name: 'anonymous' }) => user.name;

      export const label = (user: { name: string }) => getName(user);
    `,
      },
      {
        name: 'does not report a rest parameter',
        code: `
      const getName = (...users: { name: string }[]) => users[0]?.name;

      export const label = (user: { name: string }) => getName(user);
    `,
      },
      {
        name: 'does not report async helpers',
        code: `
      const getUser = async (id: string) => fetchUser(id);

      export const profile = async (id: string) => getUser(id);
    `,
      },
      {
        name: 'does not report thunks that defer evaluation',
        code: `
      const loadUser = () => fetchUser('me');

      export const lazy = () => loadUser();
    `,
      },
      {
        name: 'does not report a body that reads a computed key',
        code: `
      const getField = (user: { name: string }, key: string) => user[key as 'name'];

      export const label = (user: { name: string }) => getField(user, 'name');
    `,
      },
      {
        name: 'does not report components',
        code: `
      const UserName = (user: { name: string }) => user.name;

      export const render = (user: { name: string }) => UserName(user);
    `,
      },
      {
        name: 'does not report hooks',
        code: `
      const useUserName = (user: { name: string }) => user.name;

      export const label = (user: { name: string }) => useUserName(user);
    `,
      },
      {
        name: 'does not report helpers with an explanatory comment',
        code: `
      // Belgian invoices are addressed by the enterprise number.
      const getName = (user: { name: string }) => user.name;

      export const label = (user: { name: string }) => getName(user);
    `,
      },
      {
        name: 'does not report a reassigned binding',
        code: `
      function getName(user: { name: string }) {
        return user.name;
      }

      getName = (user: { name: string }) => user.name;

      export const label = (user: { name: string }) => getName(user);
    `,
      },
      {
        name: 'does not report when the call site passes more arguments than the helper declares',
        code: `
      const getName = (user: { name: string }) => user.name;
      const users = [{ name: 'a' }, { name: 'b' }];

      export const label = (getName as (user: { name: string }, index: number) => string)(users[0] as { name: string }, 1);
    `,
      },
    ],
    invalid: [
      {
        name: 'reports a single-use arrow that only re-exposes a property',
        code: `
      const isActive = (user: { active: boolean }) => user.active;

      export const render = (user: { active: boolean }) => (isActive(user) ? 'yes' : 'no');
    `,
        errors: [{ message: /isActive.*only re-exposes `user\.active`/s }],
      },
      {
        name: 'reports a single-use function declaration that only re-exposes a property',
        code: `
      function getName(user: { name: string }) {
        return user.name;
      }

      export const label = (user: { name: string }) => getName(user);
    `,
        errors: [{ message: /getName.*only re-exposes `user\.name`/s }],
      },
      {
        name: 'reports a single-use arrow with a block body and a single return',
        code: `
      const getCity = (user: { city: string }) => {
        return user.city;
      };

      export const city = (user: { city: string }) => getCity(user);
    `,
        errors: [{ message: /getCity/ }],
      },
      {
        name: 'reports a pure forwarding wrapper',
        code: `
      const getUser = (id: string) => fetchUser(id);

      export const profile = (id: string) => getUser(id);
    `,
        errors: [{ message: /getUser.*only forwards its arguments to `fetchUser`/s }],
      },
      {
        name: 'reports a function declaration that forwards to a method',
        code: `
      function findUser(id: string) {
        return repository.findById(id);
      }

      export const load = (id: string) => findUser(id);
    `,
        errors: [{ message: /findUser.*only forwards its arguments to `repository\.findById`/s }],
      },
      {
        name: 'reports a helper used once from a nested closure',
        code: `
      export const make = (user: { name: string }) => {
        const getName = (value: { name: string }) => value.name;
        return () => getName(user);
      };
    `,
        errors: [{ message: /getName.*only re-exposes `value\.name`/s }],
      },
      {
        name: 'reports an optional property chain',
        code: `
      const getName = (user?: { name: string }) => user?.name;

      export const label = (user?: { name: string }) => getName(user);
    `,
        errors: [{ message: /getName/ }],
      },
      {
        name: 'reports a helper whose call site passes type arguments',
        code: `
      const getUser = (id: string) => fetchUser(id);

      export const profile = (id: string) => getUser<string>(id);
    `,
        errors: [{ message: /getUser.*only forwards its arguments to `fetchUser`/s }],
      },
      {
        name: 'reports inside test files',
        filename: 'fixture.spec.ts',
        code: `
      const getName = (user: { name: string }) => user.name;

      describe('getName', () => {
        it('reads the name', () => {
          getName({ name: 'a' });
        });
      });
    `,
        errors: [{ message: /getName.*only re-exposes `user\.name`/s }],
      },
    ],
  });
});
