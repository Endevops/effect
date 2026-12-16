/**
 * @description The country registry: immutable country definitions plus explicit ways to extend them.
 *
 * The original library exposed a mutable global object and a `setCountryBBANValidation` function that wrote into it. Here the registry is plain data:
 * extension returns a new, deep-frozen registry and callers pass it to the operation they want to use it with. Mutating a registry (or a definition
 * handed to {@link withCountry}) can never leak into the bundled default.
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
 * @description Freeze a registry at all three levels: the registry, its country record, and every definition (BBAN validator functions are not
 * frozen, only the objects holding them).
 */
const freezeRegistry = (registry: CountryRegistry): CountryRegistry => {
  for (const definition of Record_.values(registry.countries)) Object.freeze(definition);
  Object.freeze(registry.countries);
  return Object.freeze(registry);
};

/**
 * @description Normalize a country code the same way IBAN input is normalized: strip separators and uppercase.
 */
const normalizeCountryCode = (code: string): string => Str.toUpperCase(Str.replaceAll(/[\s.-]+/g, '')(code));

/**
 * @description The registry bundled with the package, built from the IBAN registry and the national BBAN checksums. Deep-frozen.
 */
export const defaultCountryRegistry: CountryRegistry = freezeRegistry({ countries: countrySpecs });

/**
 * @description Add or replace one country's definition, returning a new deep-frozen registry. The definition is copied, so later mutation of the
 * caller's object cannot leak into the returned registry or the default. A usable country needs both `chars` and `bbanRegexp`; a partial definition
 * fails validation, BBAN validation and composition alike.
 */
// oxlint-disable-next-line effecttsgo/missing-pipeable-signature -- data-first only by design; no data-last overload (issue #19)
export const withCountry = (registry: CountryRegistry, code: string, definition: CountryDefinition): CountryRegistry =>
  freezeRegistry({ countries: { ...registry.countries, [normalizeCountryCode(code)]: { ...definition } } });

/**
 * @description Attach a national BBAN checksum to a known country, returning a new registry. `Option.none()` when the country is unknown, mirroring
 * the original `false` return without a global side effect.
 */
// oxlint-disable-next-line effecttsgo/missing-pipeable-signature -- data-first only by design; no data-last overload (issue #19)
export const withBBANValidation = (registry: CountryRegistry, code: string, validate: BBANValidator): Option.Option<CountryRegistry> => {
  const normalized = normalizeCountryCode(code);
  return Record_.has(registry.countries, normalized)
    ? Option.some(withCountry(registry, normalized, { ...registry.countries[normalized]!, bbanValidation: validate }))
    : Option.none();
};

/**
 * @description Remove a national BBAN checksum from a country, returning a new registry. Unknown countries return the registry unchanged.
 */
// oxlint-disable-next-line effecttsgo/missing-pipeable-signature -- data-first only by design; no data-last overload (issue #19)
export const withoutBBANValidation = (registry: CountryRegistry, code: string): CountryRegistry => {
  const normalized = normalizeCountryCode(code);
  if (!Record_.has(registry.countries, normalized)) return registry;
  const { bbanValidation: _, ...rest } = registry.countries[normalized]!;
  return withCountry(registry, normalized, rest);
};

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
 * @description Split a `"from-to"` identifier range and slice the matching part of `value`. Ranges use BBAN coordinates: 0-based offsets, both ends
 * inclusive (see `IdentifierRange` in `country.ts`).
 */
// oxlint-disable-next-line effecttsgo/missing-pipeable-signature -- data-first only by design; no data-last overload (issue #19)
export const sliceIdentifierRange = (value: string, range: string): Option.Option<string> => {
  const [from, to] = Str.split('-')(range);
  return Option.all([
    Option.fromNullishOr(from).pipe(Option.flatMap(Schema.decodeOption(IntFromDigits))),
    Option.fromNullishOr(to).pipe(Option.flatMap(Schema.decodeOption(IntFromDigits))),
  ]).pipe(Option.map(([start, end]) => Str.slice(start, end + 1)(value)));
};
