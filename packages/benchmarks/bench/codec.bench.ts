import type { XmlValue } from '@endevops/effect-codec-xml';

import { parseXml, renderXml } from '@endevops/effect-codec-xml';
import * as Effect from 'effect/Effect';
import * as Schema from 'effect/Schema';
import * as String from 'effect/String';
import { afterAll, describe, expect, test } from 'vite-plus/test';

import { Order, order, Report, report, ROWS } from './fixtures.ts';

/**
 * @description The decode rows' inputs: the documents this codec produces, encoded once here so every decode iteration reads byte-identical bytes and
 * the row measures the decoder rather than the encoder.
 */
const reportDocument = Effect.runSync(Schema.encodeEffect(Report)(report));

const orderDocument = Effect.runSync(Schema.encodeEffect(Order)(order));

/**
 * @description A record of plain character data, for isolating the renderer from the escaping it normally does.
 */
const cleanValue = { title: 'Dune', author: 'Frank Herbert', isbn: '9780441013593' };

/**
 * @description The same record with every XML-unsafe character in every field, for the other half of the escaping comparison.
 */
const dirtyValue = { title: 'Dune & <Messiah>', author: 'Frank "Frank" Herbert', isbn: 'a&b<c>d"e' };

/**
 * @description Result sink: every benchmark body folds its result into this counter (a string's length, a decoded field, a parse assigned to
 * `lastResult`), and `afterAll` reads it back. A discarded result is one the JIT may delete outright, which would measure nothing and report a very
 * fast number.
 */
let sink = 0;
let lastResult: unknown;

afterAll(() => {
  expect(sink).toBeGreaterThan(0);
  // A `-t` filter may select no parse row (e.g. encode-only), in which case no
  // body assigned `lastResult`; only assert it when a parse row actually ran.
  // Reading it here either way is what keeps the parse results from being
  // dead stores the JIT can delete.
  if (lastResult !== undefined) expect(lastResult).toBeDefined();
});

/**
 * @description How long to sample each benchmark in a group, and how long to warm it up first. Serialization is measured in the tens of microseconds
 * for the small document, so a shorter sample than Tinybench's default collects plenty of samples without a suite that takes a minute. `iterations`
 * is pinned to 3 because the large-document rows run hundreds of microseconds to milliseconds per iteration: Tinybench's default minimum of 64
 * samples is what pushes a slow task past the 60s test timeout, and the 1000ms window still smooths the sample.
 */
const BUDGET = { time: 1000, warmupTime: 50, iterations: 3 } as const;

describe('codec', () => {
  test('a small document', async ({ bench }) => {
    const encode = Schema.encodeEffect(Order);
    const decode = Schema.decodeEffect(Order);

    // Each pipeline is built once and run per iteration: one `Effect.runSync` per
    // iteration, over the whole chain. The codec's encode writes the document and
    // its decode reads one, so the round trip is just the two of them joined.
    const encodeDocument = encode(order);
    const decodeDocument = decode(orderDocument);
    const roundTrip = encode(order).pipe(Effect.flatMap(a => decode(a)));

    await bench.compare(
      bench('encode', () => {
        sink += Effect.runSync(encodeDocument).length;
      }),
      bench('decode', () => {
        sink += Effect.runSync(decodeDocument).total;
      }),
      bench('round trip', () => {
        sink += Effect.runSync(roundTrip).total;
      }),
      BUDGET
    );
  });

  test('a large document', async ({ bench }) => {
    const encode = Schema.encodeEffect(Report);
    const decode = Schema.decodeEffect(Report);

    const encodeDocument = encode(report);
    const decodeDocument = decode(reportDocument);

    await bench.compare(
      bench('encode', () => {
        sink += Effect.runSync(encodeDocument).length;
      }),
      bench('decode', () => {
        sink += Effect.runSync(decodeDocument).row.length;
      }),
      BUDGET
    );
  });

  test('the layer underneath', async ({ bench }) => {
    // The same work without the schema, so the difference between these rows and
    // the rows above is what Effect's derivation costs on every call.
    const xml: XmlValue = { '@id': 'A-1001', title: 'Dune', total: '1234.56', placed: 'true', tag: ['a', 'b', 'c'] };

    const render = renderXml(xml, { rootName: 'r' });
    const parse = parseXml('<r id="A-1001"><title>Dune</title><total>1234.56</total><placed>true</placed><tag>a</tag><tag>b</tag><tag>c</tag></r>');
    await bench.compare(
      bench('render, no schema', () => {
        sink += render.pipe(Effect.runSync).length;
      }),
      bench('parse, no schema', () => {
        lastResult = parse.pipe(Effect.runSync);
        sink += 1;
      }),
      BUDGET
    );
  });

  test('what escaping costs', async ({ bench }) => {
    // The two rows either side of these are the same render with and without
    // anything to escape, so the difference is the escaping pass itself.
    const long = String.repeat(4000)('word ');

    const renderClean = renderXml(cleanValue, { rootName: 'r' });
    const renderDirty = renderXml(dirtyValue, { rootName: 'r' });
    const renderLong = renderXml({ body: long }, { rootName: 'r' });
    const renderLongDirty = renderXml({ body: `${long}&` }, { rootName: 'r' });

    await bench.compare(
      bench('render clean text', () => {
        sink += renderClean.pipe(Effect.runSync).length;
      }),
      bench('render text needing escapes', () => {
        sink += renderDirty.pipe(Effect.runSync).length;
      }),
      bench('render 20k of clean text', () => {
        sink += renderLong.pipe(Effect.runSync).length;
      }),
      bench('render 20k of text with one unsafe character', () => {
        sink += renderLongDirty.pipe(Effect.runSync).length;
      }),
      BUDGET
    );
  });

  test('the document shape', async ({ bench }) => {
    const xml: XmlValue = {
      row: Array.from({ length: ROWS }, (_, i) => ({ '@id': `R-${i}`, sku: `SKU-${i}`, name: `Product ${i}`, price: `${i}.5` })),
    };
    const render = renderXml(xml, { rootName: 'report' });
    const renderIndented = renderXml(xml, { rootName: 'report', format: true });
    const parse = parseXml(reportDocument);
    const parsePreserveWhitespace = parseXml(reportDocument, { preserveWhitespace: true });

    await bench.compare(
      bench('render, compact', () => {
        sink += render.pipe(Effect.runSync).length;
      }),
      bench('render, indented', () => {
        sink += renderIndented.pipe(Effect.runSync).length;
      }),
      bench('parse, 500 rows', () => {
        lastResult = parse.pipe(Effect.runSync);
        sink += 1;
      }),
      bench('parse, 500 rows, keeping whitespace', () => {
        lastResult = parsePreserveWhitespace.pipe(Effect.runSync);
        sink += 1;
      }),
      BUDGET
    );
  });
});
