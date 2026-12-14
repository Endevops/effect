/**
 * @description `reporting` command group -- the B2B and B2C reporting GET operations, one transaction or payment lookup each.
 */
import type * as Effect from 'effect/Effect';
import type * as HttpClient from 'effect/http/HttpClient';

import * as Argument from 'effect/cli/Argument';
import * as Command from 'effect/cli/Command';

import * as Flowin from '#/index.ts';

import { call, supplierIdArgument } from './run.ts';

/**
 * @description The `reporting` command group.
 */
export const reportingCommand = () => {
  const get = <A, E>(
    name: string,
    groupDescription: string,
    description: string,
    idDescription: string,
    run: (input: {
      readonly id: string;
      readonly supplierId: string;
    }) => Effect.Effect<A, E, Flowin.Credentials | Flowin.FlowinHttpClient | HttpClient.HttpClient>
  ) =>
    Command.make(name).pipe(
      Command.withDescription(groupDescription),
      Command.withSubcommands([
        Command.make(
          'get',
          { supplierId: supplierIdArgument, id: Argument.String('id').pipe(Argument.withDescription(idDescription)) },
          ({ supplierId, id }) => call(run({ id, supplierId }))
        ).pipe(Command.withDescription(description)),
      ])
    );

  return Command.make('reporting').pipe(
    Command.withDescription('Reporting: B2B and B2C transactions and payments'),
    Command.withSubcommands([
      get(
        'b2b-transactions',
        'B2B reporting transactions',
        'Get one B2B reporting transaction (GET /reporting/suppliers/{supplierId}/b2b-transactions/{id})',
        'UUID of the B2B transaction, as returned when it was created',
        input => Flowin.getB2bTransaction(input)
      ),
      get(
        'b2c-transactions',
        'B2C reporting transactions',
        'Get one B2C reporting transaction (GET /reporting/suppliers/{supplierId}/b2c-transactions/{id})',
        'UUID of the B2C transaction, as returned when it was created',
        input => Flowin.getB2cTransaction(input)
      ),
      get(
        'b2b-payments',
        'B2B reporting payments',
        'Get one B2B reporting payment (GET /reporting/suppliers/{supplierId}/b2b-payments/{id})',
        'UUID of the B2B payment, as returned when it was created',
        input => Flowin.getB2bPayment(input)
      ),
      get(
        'b2c-payments',
        'B2C reporting payments',
        'Get one B2C reporting payment (GET /reporting/suppliers/{supplierId}/b2c-payments/{id})',
        'UUID of the B2C payment, as returned when it was created',
        input => Flowin.getB2cPayment(input)
      ),
    ])
  );
};
