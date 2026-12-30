/**
 * @description `suppliers` command group -- the supplier GET operations: `listSuppliers`, `getSupplier` and `getSupplierEnrollment`.
 */

import * as Argument from 'effect/cli/Argument';
import * as Command from 'effect/cli/Command';
import * as Flag from 'effect/cli/Flag';
import * as Option from 'effect/Option';

import * as Flowin from '#/index.ts';

import { call } from './run.ts';

const list = /*@__PURE__*/ Command.make(
  'list',
  {
    enterpriseIdentification: /*@__PURE__*/ Flag.String('enterprise-identification').pipe(
      /*@__PURE__*/ Flag.withDescription('Only suppliers with this enterprise identification'),
      Flag.optional
    ),
    onboardingStatus: /*@__PURE__*/ Flag.Literals('onboarding-status', ['CREATED', 'APPROVED', 'REJECTED', 'ONBOARDED', 'OFFBOARDED']).pipe(
      /*@__PURE__*/ Flag.withDescription('Only suppliers with this onboarding status'),
      Flag.optional
    ),
    pageNumber: /*@__PURE__*/ Flag.Int('page-number').pipe(/*@__PURE__*/ Flag.withDescription('Page number (page[number])'), Flag.optional),
    pageSize: /*@__PURE__*/ Flag.Int('page-size').pipe(/*@__PURE__*/ Flag.withDescription('Page size, 1-2000 (page[size])'), Flag.optional),
  },
  ({ enterpriseIdentification, onboardingStatus, pageNumber, pageSize }) =>
    call(
      Flowin.listSuppliers({
        enterpriseIdentification: Option.getOrUndefined(enterpriseIdentification),
        onboardingStatus: Option.getOrUndefined(onboardingStatus),
        page_number_: Option.getOrUndefined(pageNumber),
        page_size_: Option.getOrUndefined(pageSize),
      })
    )
).pipe(/*@__PURE__*/ Command.withDescription('List suppliers (GET /suppliers)'));

const get = /*@__PURE__*/ Command.make('get', { id: Argument.String('id').pipe(Argument.withDescription('UUID of the supplier')) }, ({ id }) =>
  call(Flowin.getSupplier({ id }))
).pipe(/*@__PURE__*/ Command.withDescription('Get one supplier by id (GET /suppliers/{id})'));

const enrollment = Command.make('enrollment', { id: Argument.String('id').pipe(Argument.withDescription('UUID of the supplier')) }, ({ id }) =>
  call(Flowin.getSupplierEnrollment({ id }))
).pipe(/*@__PURE__*/ Command.withDescription('Get a supplier enrollment (GET /suppliers/{id}/enrollment)'));

/**
 * @description The `suppliers` command group.
 */
export const suppliersCommand = /*@__PURE__*/ Command.make('suppliers').pipe(
  /*@__PURE__*/ Command.withDescription('Suppliers: list, get one, and enrollment'),
  /*@__PURE__*/ Command.withSubcommands([list, get, enrollment])
);
