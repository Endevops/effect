/**
 * @description `reporting` command group -- the B2B and B2C reporting GET operations, one transaction or payment lookup each.
 */

import * as Argument from 'effect/cli/Argument';
import * as Command from 'effect/cli/Command';

import * as Flowin from '#/index.ts';

import { supplierIdArgument } from './flags.ts';
import { call } from './run.ts';

const b2bTransaction = /*@__PURE__*/ Command.make(
  'get',
  {
    supplierId: supplierIdArgument,
    id: /*@__PURE__*/ Argument.String('id').pipe(Argument.withDescription('UUID of the B2B transaction, as returned when it was created')),
  },
  ({ supplierId, id }) => call(Flowin.getB2bTransaction({ id, supplierId }))
).pipe(/*@__PURE__*/ Command.withDescription('Get one B2B reporting transaction (GET /reporting/suppliers/{supplierId}/b2b-transactions/{id})'));

const b2cTransaction = /*@__PURE__*/ Command.make(
  'get',
  {
    supplierId: supplierIdArgument,
    id: /*@__PURE__*/ Argument.String('id').pipe(Argument.withDescription('UUID of the B2C transaction, as returned when it was created')),
  },
  ({ supplierId, id }) => call(Flowin.getB2cTransaction({ id, supplierId }))
).pipe(/*@__PURE__*/ Command.withDescription('Get one B2C reporting transaction (GET /reporting/suppliers/{supplierId}/b2c-transactions/{id})'));

const b2bPayment = /*@__PURE__*/ Command.make(
  'get',
  {
    supplierId: supplierIdArgument,
    id: /*@__PURE__*/ Argument.String('id').pipe(/*@__PURE__*/ Argument.withDescription('UUID of the B2B payment, as returned when it was created')),
  },
  ({ supplierId, id }) => call(Flowin.getB2bPayment({ id, supplierId }))
).pipe(/*@__PURE__*/ Command.withDescription('Get one B2B reporting payment (GET /reporting/suppliers/{supplierId}/b2b-payments/{id})'));

const b2cPayment = /*@__PURE__*/ Command.make(
  'get',
  {
    supplierId: supplierIdArgument,
    id: /*@__PURE__*/ Argument.String('id').pipe(/*@__PURE__*/ Argument.withDescription('UUID of the B2C payment, as returned when it was created')),
  },
  ({ supplierId, id }) => call(Flowin.getB2cPayment({ id, supplierId }))
).pipe(/*@__PURE__*/ Command.withDescription('Get one B2C reporting payment (GET /reporting/suppliers/{supplierId}/b2c-payments/{id})'));

/**
 * @description The `reporting` command group.
 */
export const reportingCommand = /*@__PURE__*/ Command.make('reporting').pipe(
  /*@__PURE__*/ Command.withDescription('Reporting: B2B and B2C transactions and payments'),
  /*@__PURE__*/ Command.withSubcommands([
    Command.make('b2b-transactions').pipe(Command.withDescription('B2B reporting transactions'), Command.withSubcommands([b2bTransaction])),
    Command.make('b2c-transactions').pipe(Command.withDescription('B2C reporting transactions'), Command.withSubcommands([b2cTransaction])),
    Command.make('b2b-payments').pipe(Command.withDescription('B2B reporting payments'), Command.withSubcommands([b2bPayment])),
    Command.make('b2c-payments').pipe(Command.withDescription('B2C reporting payments'), Command.withSubcommands([b2cPayment])),
  ])
);
