/**
 * @description `suppliers` command group -- the supplier GET operations: `listSuppliers`, `getSupplier` and `getSupplierEnrollment`.
 */
import { Option } from 'effect';
import * as Argument from 'effect/cli/Argument';
import * as Command from 'effect/cli/Command';
import * as Flag from 'effect/cli/Flag';

import * as Flowin from '#/index.ts';

import { call } from './run.ts';

/**
 * @description The `suppliers` command group.
 */
export const suppliersCommand = () => {
  const list = Command.make(
    'list',
    {
      enterpriseIdentification: Flag.optional(
        Flag.String('enterprise-identification').pipe(Flag.withDescription('Only suppliers with this enterprise identification'))
      ),
      onboardingStatus: Flag.optional(
        Flag.Literals('onboarding-status', ['CREATED', 'APPROVED', 'REJECTED', 'ONBOARDED', 'OFFBOARDED']).pipe(
          Flag.withDescription('Only suppliers with this onboarding status')
        )
      ),
      pageNumber: Flag.optional(Flag.Int('page-number').pipe(Flag.withDescription('Page number (page[number])'))),
      pageSize: Flag.optional(Flag.Int('page-size').pipe(Flag.withDescription('Page size, 1-2000 (page[size])'))),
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
  ).pipe(Command.withDescription('List suppliers (GET /suppliers)'));

  const get = Command.make('get', { id: Argument.String('id').pipe(Argument.withDescription('UUID of the supplier')) }, ({ id }) =>
    call(Flowin.getSupplier({ id }))
  ).pipe(Command.withDescription('Get one supplier by id (GET /suppliers/{id})'));

  const enrollment = Command.make('enrollment', { id: Argument.String('id').pipe(Argument.withDescription('UUID of the supplier')) }, ({ id }) =>
    call(Flowin.getSupplierEnrollment({ id }))
  ).pipe(Command.withDescription('Get a supplier enrollment (GET /suppliers/{id}/enrollment)'));

  return Command.make('suppliers').pipe(
    Command.withDescription('Suppliers: list, get one, and enrollment'),
    Command.withSubcommands([list, get, enrollment])
  );
};
