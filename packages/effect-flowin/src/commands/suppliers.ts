/**
 * @description `suppliers` command group -- the supplier GET operations: `listSuppliers`, `getSupplier` and `getSupplierEnrollment`.
 */
import { Option } from 'effect';
import * as Argument from 'effect/cli/Argument';
import * as Command from 'effect/cli/Command';
import * as Flag from 'effect/cli/Flag';

import * as Flowin from '#/index.ts';

import type { FlowinLayer } from './run.ts';

import { call } from './run.ts';

/**
 * @description The `suppliers` command group.
 */
export const suppliersCommand = (layer: FlowinLayer) => {
  const list = Command.make(
    'list',
    {
      enterpriseIdentification: Flag.optional(Flag.String('enterprise-identification')),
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
        }),
        layer
      )
  ).pipe(Command.withDescription('List suppliers'));

  const get = Command.make('get', { id: Argument.String('id') }, ({ id }) => call(Flowin.getSupplier({ id }), layer)).pipe(
    Command.withDescription('Get one supplier by id')
  );

  const enrollment = Command.make('enrollment', { id: Argument.String('id') }, ({ id }) => call(Flowin.getSupplierEnrollment({ id }), layer)).pipe(
    Command.withDescription('Get a supplier enrollment')
  );

  return Command.make('suppliers').pipe(Command.withSubcommands([list, get, enrollment]));
};
