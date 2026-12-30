import * as DateTime from 'effect/DateTime';
// oxlint-disable vitest/expect-expect -- TestSchema assertion helpers perform the checks
import { describe, it } from 'vite-plus/test';

import { decoding } from '#/test/schema-asserts.ts';

import { PeppolDelivery } from './peppol-delivery-schema.ts';

describe('PeppolDelivery', () => {
  const decode = decoding(PeppolDelivery);

  it('should parse an empty delivery', () => decode.succeed({}));

  it('should parse a delivery with location and party', () =>
    decode.succeed(
      {
        actualDeliveryDate: '2017-12-01',
        deliveryLocation: { id: { id: '83745498753497', schemeId: '0088' }, address: { countryCode: { identificationCode: 'GB' } } },
        deliveryParty: { partyName: { name: 'Buyer Company Ltd' } },
      },
      {
        actualDeliveryDate: DateTime.makeUnsafe('2017-12-01'),
        deliveryLocation: { id: { id: '83745498753497', schemeId: '0088' }, address: { countryCode: { identificationCode: 'GB' } } },
        deliveryParty: { partyName: { name: 'Buyer Company Ltd' } },
      }
    ));

  it('should reject an invalid actual delivery date', () =>
    decode.fail({ actualDeliveryDate: '01-12-2017' }, 'Expected a string matching the RegExp ^\\d{4}-\\d{2}-\\d{2}Z?$\n  at ["actualDeliveryDate"]'));

  it('should reject a delivery location id without an id', () =>
    decode.fail({ deliveryLocation: { id: {} } }, 'Missing key\n  at ["deliveryLocation"]["id"]["id"]'));

  it('should reject a delivery party without a name', () =>
    decode.fail({ deliveryParty: { partyName: {} } }, 'Missing key\n  at ["deliveryParty"]["partyName"]["name"]'));
});
