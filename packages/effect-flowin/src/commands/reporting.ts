/**
 * @description `reporting` command group -- the B2B and B2C reporting GET operations, one transaction or payment lookup each.
 */

import * as Argument from 'effect/cli/Argument';
import * as Command from 'effect/cli/Command';

import * as Flowin from '#/index.ts';

import { supplierIdArgument } from './flags.ts';
import { call } from './run.ts';

const b2bTransaction = Command.make(
  'get',
  {
    supplierId: supplierIdArgument,
    id: Argument.String('id').pipe(Argument.withDescription('UUID of the B2B transaction, as returned when it was created')),
  },
  ({ supplierId, id }) => call(Flowin.getB2bTransaction({ id, supplierId }))
).pipe(Command.withDescription('Get one B2B reporting transaction (GET /reporting/suppliers/{supplierId}/b2b-transactions/{id})'));

const b2cTransaction = Command.make(
  'get',
  {
    supplierId: supplierIdArgument,
    id: Argument.String('id').pipe(Argument.withDescription('UUID of the B2C transaction, as returned when it was created')),
  },
  ({ supplierId, id }) => call(Flowin.getB2cTransaction({ id, supplierId }))
).pipe(Command.withDescription('Get one B2C reporting transaction (GET /reporting/suppliers/{supplierId}/b2c-transactions/{id})'));

const b2bPayment = Command.make(
  'get',
  {
    supplierId: supplierIdArgument,
    id: Argument.String('id').pipe(Argument.withDescription('UUID of the B2B payment, as returned when it was created')),
  },
  ({ supplierId, id }) => call(Flowin.getB2bPayment({ id, supplierId }))
).pipe(Command.withDescription('Get one B2B reporting payment (GET /reporting/suppliers/{supplierId}/b2b-payments/{id})'));

const b2cPayment = Command.make(
  'get',
  {
    supplierId: supplierIdArgument,
    id: Argument.String('id').pipe(Argument.withDescription('UUID of the B2C payment, as returned when it was created')),
  },
  ({ supplierId, id }) => call(Flowin.getB2cPayment({ id, supplierId }))
).pipe(Command.withDescription('Get one B2C reporting payment (GET /reporting/suppliers/{supplierId}/b2c-payments/{id})'));

/**
 * @description The `reporting` command group.
 */
export const reportingCommand = Command.make('reporting').pipe(
  Command.withDescription('Reporting: B2B and B2C transactions and payments'),
  Command.withSubcommands([
    Command.make('b2b-transactions').pipe(Command.withDescription('B2B reporting transactions'), Command.withSubcommands([b2bTransaction])),
    Command.make('b2c-transactions').pipe(Command.withDescription('B2C reporting transactions'), Command.withSubcommands([b2cTransaction])),
    Command.make('b2b-payments').pipe(Command.withDescription('B2B reporting payments'), Command.withSubcommands([b2bPayment])),
    Command.make('b2c-payments').pipe(Command.withDescription('B2C reporting payments'), Command.withSubcommands([b2cPayment])),
  ])
);
