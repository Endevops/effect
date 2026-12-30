// oxlint-disable vitest/expect-expect -- TestSchema assertion helpers perform the checks
import * as TestSchema from 'effect/testing/TestSchema';
import { describe, it } from 'vite-plus/test';

import { PeppolAddress } from './peppol-address-schema.ts';

describe('PeppolAddress', () => {
  const testSchema = new TestSchema.Asserts(PeppolAddress);
  const decode = testSchema.decoding();

  it('should parse a minimal address', () => decode.succeed({ countryCode: { identificationCode: 'GB' } }));

  it('should parse an address with all optional fields', () =>
    decode.succeed({
      additionalStreetName: 'Po Box 351',
      addressLine: { line: 'Building 23' },
      cityName: 'London',
      countryCode: { identificationCode: 'GB' },
      countrySubentity: 'Region A',
      postalZone: 'W1G 8LZ',
      streetName: 'Main Street 1',
    }));

  it('should reject an address without a country code', () => decode.fail({ cityName: 'London' }, 'Missing key\n  at ["countryCode"]'));

  it('should reject an address whose country code is missing the identification code', () =>
    decode.fail({ countryCode: {} }, 'Missing key\n  at ["countryCode"]["identificationCode"]'));

  it('should reject a non-string street name', () =>
    decode.fail({ countryCode: { identificationCode: 'GB' }, streetName: 42 }, 'Expected string | undefined\n  at ["streetName"]'));
});
