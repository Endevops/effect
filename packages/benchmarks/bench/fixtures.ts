import { toCodecXml } from '@endevops/effect-codec-xml';
import * as Schema from 'effect/Schema';

/**
 * @description The one shared Order/Report fixture for the benchmark suites. `codec.bench.ts` and `comparison.bench.ts` both measure this schema and
 * this value, so a row in one file and the matching row in the other are the same work. The schema uses `Schema.Finite` for its numbers: the
 * comparison's plain builder receives the same value, so the schema choice does not change what is measured on either side.
 */
export const Order = toCodecXml(
  Schema.Struct({
    '@id': Schema.String,
    '@currency': Schema.String,
    total: Schema.Finite,
    placed: Schema.Boolean,
    note: Schema.String,
    customer: Schema.Struct({ '@id': Schema.String, name: Schema.String, email: Schema.String }),
    line: Schema.Array(Schema.Struct({ sku: Schema.String, qty: Schema.Finite, price: Schema.Finite })),
  }),
  { rootName: 'order' }
);

/**
 * @description One order, as a plain object. Built once: the benchmarks measure serialization, not the cost of assembling the thing being serialized.
 */
export const order = {
  '@id': 'A-1001',
  '@currency': 'EUR',
  total: 1234.56,
  placed: true,
  note: 'deliver after 5pm',
  customer: { '@id': 'C-77', name: 'Ada Lovelace', email: 'ada@example.com' },
  line: [
    { sku: 'SKU-1', qty: 2, price: 199.99 },
    { sku: 'SKU-2', qty: 1, price: 834.58 },
  ],
} satisfies typeof Order.Type;

/**
 * @description A document with many rows, which is where per-element and per-character costs stop being noise: anything that scales with the number
 * of elements or the number of characters shows up here and nowhere else.
 */
const Row = Schema.Struct({ '@id': Schema.String, '@qty': Schema.String, sku: Schema.String, name: Schema.String, price: Schema.Finite });

/**
 * @description How many rows the large document has. Large enough that per-row costs dominate the per-call costs, small enough to keep the suite
 * quick.
 */
export const ROWS = 500;

/**
 * @description The rows, as one value. Typed against the schema rather than with `satisfies`, so the benchmark cannot drift from the schema it feeds.
 */
export const report: { row: globalThis.Array<typeof Row.Type> } = {
  row: Array.from({ length: ROWS }, (_, i) => ({
    '@id': `R-${i}`,
    '@qty': `${i % 7}`,
    sku: `SKU-${i}`,
    name: `Product number ${i}`,
    price: i + 0.5,
  })),
};

export const Report = toCodecXml(Schema.Struct({ row: Schema.Array(Row) }), { rootName: 'report' });
