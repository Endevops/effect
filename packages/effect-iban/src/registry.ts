/**
 * @description The country registry: immutable country definitions plus explicit ways to extend them.
 *
 * The original library exposed a mutable global object and a `setCountryBBANValidation` function that wrote into it. Here the registry is plain data:
 * extension returns a new registry and callers pass it to the operation they want to use it with.
 */

import * as Effect from 'effect/Effect';
import * as Option from 'effect/Option';
import * as Record_ from 'effect/Record';
import * as Schema from 'effect/Schema';
import * as Str from 'effect/String';

import type { BBANValidator, CountryDefinition, CountryInfoMap, CountryRegistry } from './country.ts';

import { countrySpecs } from './data/countrySpecs.ts';
import { IntFromDigits } from './parsing.ts';

/**
 * @description The registry bundled with the package, built from the IBAN registry and the national BBAN checksums.
 */
export const defaultCountryRegistry: CountryRegistry = { countries: countrySpecs };

/**
 * @description Add or replace one country's definition, returning a new registry.
 */
export function withCountry(code: string, definition: CountryDefinition): (registry: CountryRegistry) => CountryRegistry;
export function withCountry(registry: CountryRegistry, code: string, definition: CountryDefinition): CountryRegistry;
export function withCountry(
  registryOrCode: CountryRegistry | string,
  codeOrDefinition: string | CountryDefinition,
  maybeDefinition?: CountryDefinition
): CountryRegistry | ((registry: CountryRegistry) => CountryRegistry) {
  if (typeof registryOrCode === 'string') {
    const code = registryOrCode;
    const definition = codeOrDefinition as CountryDefinition;
    return registry => ({ countries: { ...registry.countries, [code]: definition } });
  }
  return { countries: { ...registryOrCode.countries, [codeOrDefinition as string]: maybeDefinition! } };
}

/**
 * @description Attach a national BBAN checksum to a known country, returning a new registry. `Option.none()` when the country is unknown, mirroring
 * the original `false` return without a global side effect.
 */
export function withBBANValidation(code: string, validate: BBANValidator): (registry: CountryRegistry) => Option.Option<CountryRegistry>;
export function withBBANValidation(registry: CountryRegistry, code: string, validate: BBANValidator): Option.Option<CountryRegistry>;
export function withBBANValidation(
  registryOrCode: CountryRegistry | string,
  codeOrValidate: string | BBANValidator,
  maybeValidate?: BBANValidator
): Option.Option<CountryRegistry> | ((registry: CountryRegistry) => Option.Option<CountryRegistry>) {
  if (typeof registryOrCode === 'string') {
    const code = registryOrCode;
    const validate = codeOrValidate as BBANValidator;
    return registry => withBBANValidation(registry, code, validate);
  }
  const code = codeOrValidate as string;
  const validate = maybeValidate as BBANValidator;
  return Record_.has(registryOrCode.countries, code)
    ? Option.some(withCountry(registryOrCode, code, { ...registryOrCode.countries[code]!, bbanValidation: validate }))
    : Option.none();
}

/**
 * @description Remove a national BBAN checksum from a country, returning a new registry.
 */
export function withoutBBANValidation(code: string): (registry: CountryRegistry) => CountryRegistry;
export function withoutBBANValidation(registry: CountryRegistry, code: string): CountryRegistry;
export function withoutBBANValidation(
  registryOrCode: CountryRegistry | string,
  maybeCode?: string
): CountryRegistry | ((registry: CountryRegistry) => CountryRegistry) {
  if (typeof registryOrCode === 'string') {
    const code = registryOrCode;
    return registry => withoutBBANValidation(registry, code);
  }
  const code = maybeCode as string;
  const { bbanValidation: _, ...rest } = registryOrCode.countries[code] ?? {};
  return Record_.has(registryOrCode.countries, code) ? withCountry(registryOrCode, code, rest) : registryOrCode;
}

/**
 * @description The data-only view of every country, with nullable fields as `Option`.
 */
export const countrySpecifications = (registry: CountryRegistry = defaultCountryRegistry): CountryInfoMap =>
  Record_.map(registry.countries, country => ({
    chars: Option.fromNullishOr(country.chars),
    bbanRegexp: Option.fromNullishOr(country.bbanRegexp),
    ibanRegistry: country.ibanRegistry ?? false,
    sepa: country.sepa ?? false,
  }));

/**
 * @description Effect wrapper around {@link countrySpecifications}, for callers composing with the rest of the Effect-native API.
 */
export const getCountrySpecifications = (registry: CountryRegistry = defaultCountryRegistry): Effect.Effect<CountryInfoMap> =>
  Effect.sync(() => countrySpecifications(registry));

/**
 * @description Split a `"from-to"` identifier range and slice the matching part of `value`. Both ends are inclusive, as in the IBAN registry.
 */
export function sliceIdentifierRange(range: string): (value: string) => Option.Option<string>;
export function sliceIdentifierRange(value: string, range: string): Option.Option<string>;
export function sliceIdentifierRange(valueOrRange: string, maybeRange?: string): Option.Option<string> | ((value: string) => Option.Option<string>) {
  if (maybeRange === undefined) {
    const range = valueOrRange;
    return value => sliceIdentifierRange(value, range);
  }
  const value = valueOrRange;
  const range = maybeRange;
  const [from, to] = Str.split('-')(range);
  return Option.all([
    Option.fromNullishOr(from).pipe(Option.flatMap(Schema.decodeOption(IntFromDigits))),
    Option.fromNullishOr(to).pipe(Option.flatMap(Schema.decodeOption(IntFromDigits))),
  ]).pipe(Option.map(([start, end]) => Str.slice(start, end + 1)(value)));
}
