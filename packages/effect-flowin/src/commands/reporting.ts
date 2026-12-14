/**
 * @description `reporting` command group -- the B2B and B2C reporting GET operations, one transaction or payment lookup each.
 */
import type * as Effect from 'effect/Effect';
import type * as HttpClient from 'effect/http/HttpClient';

import * as Argument from 'effect/cli/Argument';
import * as Command from 'effect/cli/Command';

import * as Flowin from '#/index.ts';

import type { FlowinLayer } from './run.ts';

import { call } from './run.ts';

/**
 * @description The `reporting` command group.
 */
export const reportingCommand = (layer: FlowinLayer) => {
  const get = <A, E>(
    name: string,
    description: string,
    run: (input: {
      readonly id: string;
      readonly supplierId: string;
    }) => Effect.Effect<A, E, Flowin.Credentials | Flowin.FlowinHttpClient | HttpClient.HttpClient>
  ) =>
    Command.make(name).pipe(
      Command.withSubcommands([
        Command.make('get', { supplierId: Argument.String('supplierId'), id: Argument.String('id') }, ({ supplierId, id }) =>
          call(run({ id, supplierId }), layer)
        ).pipe(Command.withDescription(description)),
      ])
    );

  return Command.make('reporting').pipe(
    Command.withSubcommands([
      get('b2b-transactions', 'Get one B2B reporting transaction', input => Flowin.getB2bTransaction(input)),
      get('b2c-transactions', 'Get one B2C reporting transaction', input => Flowin.getB2cTransaction(input)),
      get('b2b-payments', 'Get one B2B reporting payment', input => Flowin.getB2bPayment(input)),
      get('b2c-payments', 'Get one B2C reporting payment', input => Flowin.getB2cPayment(input)),
    ])
  );
};
