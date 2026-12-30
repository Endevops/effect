// oxlint-disable vitest/expect-expect -- TestSchema assertion helpers perform the checks
import * as TestSchema from 'effect/testing/TestSchema';
import { describe, it } from 'vite-plus/test';

import { PeppolContact } from './peppol-contact-schema.ts';

describe('PeppolContact', () => {
  const testSchema = new TestSchema.Asserts(PeppolContact);
  const decode = testSchema.decoding();

  it('should parse an empty contact', () => decode.succeed({}));

  it('should parse a contact with all fields', () =>
    decode.succeed({ name: 'John Doe', telephone: '+44 20 1234 5678', electronicMail: 'john@example.com' }));

  it('should reject a non-string name', () => decode.fail({ name: 42 }, 'Expected string | undefined\n  at ["name"]'));
});
