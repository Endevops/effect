import { toCodecXml } from '@endevops/effect-codec-xml';
import { XMLParser as NodableXMLParser } from '@nodable/flexible-xml-parser';
import * as Effect from 'effect/Effect';
import * as Schema from 'effect/Schema';
import * as String from 'effect/String';
import UpstreamXMLBuilder from 'fast-xml-builder';
import { XMLParser as UpstreamXMLParser } from 'fast-xml-parser';
import { afterAll, describe, expect, test } from 'vite-plus/test';

import { Order, order, Report, report } from './fixtures.ts';

const ROOT = 'order';
const REPORT_ROOT = 'report';
const Note = toCodecXml(Schema.Struct({ body: Schema.String }), { rootName: 'note' });
const NOTE = `${String.repeat(700)('lorem ipsum dolor sit amet ')}& <tag> "quoted"`;
const note = { body: NOTE } satisfies typeof Note.Type;
const NOTE_ROOT = 'note';
const ATOM = 'http://www.w3.org/2005/Atom';
const META = 'urn:meta';
const Feed = toCodecXml(
  Schema.Struct({
    '@version': Schema.String.annotate({ xmlNamespace: META, xmlPrefix: 'meta' }),
    title: Schema.String,
    updated: Schema.String,
    entry: Schema.Array(Schema.Struct({ title: Schema.String, link: Schema.Struct({ '@href': Schema.String }) })),
  }).annotate({ xmlNamespace: ATOM }),
  { rootName: 'feed' }
);
const feed = {
  '@version': '1',
  title: 'Example Feed',
  updated: '2026-10-02T00:00:00Z',
  entry: [
    { title: 'First entry', link: { '@href': 'https://example.com/1' } },
    { title: 'Second entry', link: { '@href': 'https://example.com/2' } },
  ],
} satisfies typeof Feed.Type;
const FEED_ROOT = 'feed';

/**
 * @description The same feed for the plain builders. They have no annotations to read, so the namespace declarations are spelled out by hand and the
 * prefixed names are written where the codec writes them.
 */
const feedWire = {
  '@xmlns': ATOM,
  '@xmlns:meta': META,
  '@meta:version': feed['@version'],
  title: feed.title,
  updated: feed.updated,
  entry: feed.entry,
};

const BUILDER_OPTIONS = { attributeNamePrefix: '@', ignoreAttributes: false, suppressEmptyNode: true, format: false } as const;

const upstreamBuilder = new UpstreamXMLBuilder({ ...BUILDER_OPTIONS });
const upstreamParser = new UpstreamXMLParser({ ignoreAttributes: false, attributeNamePrefix: '@', parseAttributeValue: false });
const nodableParser = new NodableXMLParser({ skip: { attributes: false } });

const encodeOrder = Schema.encodeEffect(Order);
const encodeReport = Schema.encodeEffect(Report);
const encodeNote = Schema.encodeEffect(Note);
const encodeFeed = Schema.encodeEffect(Feed);
const decodeOrder = Schema.decodeEffect(Order);
const decodeReport = Schema.decodeEffect(Report);
const decodeNote = Schema.decodeEffect(Note);
const decodeFeed = Schema.decodeEffect(Feed);

/**
 * @description Encoding one value to a document is a single effect now: the codec's encode writes the text. The encoding benchmarks run that effect
 * per iteration, which is the whole object-to-XML job. The decoding benchmarks read the document it produces, encoded once here so their bytes are
 * identical on every iteration.
 */
const encodeOrderDocument = encodeOrder(order);
const encodeReportDocument = encodeReport(report);
const encodeNoteDocument = encodeNote(note);
const encodeFeedDocument = encodeFeed(feed);

const orderDocument = Effect.runSync(encodeOrderDocument);

// The small order carries no character either builder escapes differently, so the two encoders agree byte for byte on it. Asserted here so
// the encoding comparison below keeps measuring the same bytes; the large-text case is not asserted, because the builders differ there on
// which characters in text they escape.
expect(upstreamBuilder.build({ [ROOT]: order })).toBe(orderDocument);
const reportDocument = Effect.runSync(encodeReportDocument);
const noteDocument = Effect.runSync(encodeNoteDocument);
const feedDocument = Effect.runSync(encodeFeedDocument);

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
 * @description How long to sample each benchmark in a group, and how long to warm it up first. A small document takes single-digit microseconds, so a
 * shorter sample than Tinybench's default still collects tens of thousands of samples without a suite that takes a minute. `iterations` is pinned to
 * 3 because the 500-row and large-text rows run hundreds of microseconds to milliseconds per iteration: Tinybench's default minimum of 64 samples is
 * what pushes a slow task past the 60s test timeout, and the 1000ms window still smooths the sample.
 */
const BUDGET = { time: 1000, warmupTime: 50, iterations: 3 } as const;

describe('encoding', () => {
  test('a small document', async ({ bench }) => {
    // The encode rows are only a fair comparison if both sides write the same bytes, so assert wire-equality before measuring either one.
    expect(Effect.runSync(encodeOrderDocument)).toBe(upstreamBuilder.build({ [ROOT]: order }));
    await bench.compare(
      bench('@endevops/effect-codec-xml', () => {
        sink += encodeOrderDocument.pipe(Effect.runSync).length;
      }),
      bench('fast-xml-builder', () => {
        sink += upstreamBuilder.build({ [ROOT]: order }).length;
      }),
      BUDGET
    );
  });

  test('a 500-row document', async ({ bench }) => {
    expect(Effect.runSync(encodeReportDocument)).toBe(upstreamBuilder.build({ [REPORT_ROOT]: report }));
    await bench.compare(
      bench('@endevops/effect-codec-xml', () => {
        sink += encodeReportDocument.pipe(Effect.runSync).length;
      }),
      bench('fast-xml-builder', () => {
        sink += upstreamBuilder.build({ [REPORT_ROOT]: report }).length;
      }),
      BUDGET
    );
  });

  test('one large text node', async ({ bench }) => {
    expect(Effect.runSync(encodeNoteDocument)).toBe(upstreamBuilder.build({ [NOTE_ROOT]: note }));
    await bench.compare(
      bench('@endevops/effect-codec-xml', () => {
        sink += encodeNoteDocument.pipe(Effect.runSync).length;
      }),
      bench('fast-xml-builder', () => {
        sink += upstreamBuilder.build({ [NOTE_ROOT]: note }).length;
      }),
      BUDGET
    );
  });

  test('a namespaced document', async ({ bench }) => {
    expect(Effect.runSync(encodeFeedDocument)).toBe(upstreamBuilder.build({ [FEED_ROOT]: feedWire }));
    await bench.compare(
      bench('@endevops/effect-codec-xml', () => {
        sink += encodeFeedDocument.pipe(Effect.runSync).length;
      }),
      bench('fast-xml-builder', () => {
        sink += upstreamBuilder.build({ [FEED_ROOT]: feedWire }).length;
      }),
      BUDGET
    );
  });
});

// The decode rows are not the same job on both sides: the codec row schema-validates into the typed value, the npm rows only parse to a plain
// object. The labels say so, because comparing them as if they were the same work would flatter the parsers.
describe('decoding', () => {
  test('a small document', async ({ bench }) => {
    const decode = decodeOrder(orderDocument);
    expect(Effect.runSync(decode)).toEqual(order);
    await bench.compare(
      bench('@endevops/effect-codec-xml (schema-validated decode)', () => {
        sink += decode.pipe(Effect.runSync).total;
      }),
      bench('fast-xml-parser (bare parse, no schema validation)', () => {
        lastResult = upstreamParser.parse(orderDocument);
        sink += 1;
      }),
      bench('@nodable/flexible-xml-parser (bare parse, no schema validation)', () => {
        lastResult = nodableParser.parse(orderDocument);
        sink += 1;
      }),
      BUDGET
    );
  });

  test('a 500-row document', async ({ bench }) => {
    const decode = decodeReport(reportDocument);
    expect(Effect.runSync(decode)).toEqual(report);
    await bench.compare(
      bench('@endevops/effect-codec-xml (schema-validated decode)', () => {
        sink += decode.pipe(Effect.runSync).row.length;
      }),
      bench('fast-xml-parser (bare parse, no schema validation)', () => {
        lastResult = upstreamParser.parse(reportDocument);
        sink += 1;
      }),
      bench('@nodable/flexible-xml-parser (bare parse, no schema validation)', () => {
        lastResult = nodableParser.parse(reportDocument);
        sink += 1;
      }),
      BUDGET
    );
  });

  test('one large text node', async ({ bench }) => {
    const decode = decodeNote(noteDocument);
    expect(Effect.runSync(decode)).toEqual(note);
    await bench.compare(
      bench('@endevops/effect-codec-xml (schema-validated decode)', () => {
        sink += decode.pipe(Effect.runSync).body.length;
      }),
      bench('fast-xml-parser (bare parse, no schema validation)', () => {
        lastResult = upstreamParser.parse(noteDocument);
        sink += 1;
      }),
      bench('@nodable/flexible-xml-parser (bare parse, no schema validation)', () => {
        lastResult = nodableParser.parse(noteDocument);
        sink += 1;
      }),
      BUDGET
    );
  });

  test('a namespaced document', async ({ bench }) => {
    const decode = decodeFeed(feedDocument);
    expect(Effect.runSync(decode)).toEqual(feed);
    await bench.compare(
      bench('@endevops/effect-codec-xml (schema-validated decode)', () => {
        sink += decodeFeed(feedDocument).pipe(Effect.runSync).entry.length;
      }),
      bench('fast-xml-parser (bare parse, no schema validation)', () => {
        lastResult = upstreamParser.parse(feedDocument);
        sink += 1;
      }),
      bench('@nodable/flexible-xml-parser (bare parse, no schema validation)', () => {
        lastResult = nodableParser.parse(feedDocument);
        sink += 1;
      }),
      BUDGET
    );
  });
});

test('a full round trip, both halves measured', async ({ bench }) => {
  const decode = encodeOrderDocument.pipe(Effect.flatMap(a => decodeOrder(a)));
  await bench.compare(
    bench('@endevops/effect-codec-xml (schema-validated round trip)', () => {
      sink += decode.pipe(Effect.runSync).total;
    }),
    bench('fast-xml-builder + fast-xml-parser (bare build and parse, no schema)', () => {
      const document = upstreamBuilder.build({ [ROOT]: order });
      lastResult = upstreamParser.parse(document);
      sink += document.length;
    }),
    bench('fast-xml-builder + @nodable/flexible-xml-parser (bare build and parse, no schema)', () => {
      const document = upstreamBuilder.build({ [ROOT]: order });
      lastResult = nodableParser.parse(document);
      sink += document.length;
    }),
    BUDGET
  );
});
