/**
 * @description Specs for the tracing surface. `parseXml` carries a span with the size of the work it covers, so a profile can attribute a slow parse
 * to the input that produced it. `toCodecXml` is a Schema, and tracing a schema encode or decode is Effect's concern rather than this package's;
 * `renderXml` is an `Effect` too but opens no span, and `parseXmlDocument` is left untraced.
 */

import { describe, expect, it } from '@effect/vitest';
import * as Array from 'effect/Array';
import * as Effect from 'effect/Effect';
import * as Option from 'effect/Option';
import * as Predicate from 'effect/Predicate';
import * as Tracer from 'effect/Tracer';

import { parseXml } from '#/index.ts';

const isEnded = Predicate.isTagged('Ended');

/**
 * @description Runs an effect with a tracer that keeps every span it creates, so a spec can assert on what a trace would have shown.
 *
 * @param effect - The effect to run.
 *
 * @returns The successful value and the spans, in creation order.
 */
const traced = Effect.fnUntraced(function* <A, E, R>(effect: Effect.Effect<A, E, R>) {
  const spans: Array<Tracer.NativeSpan> = [];
  const tracer = Tracer.make({
    span(options) {
      const span = new Tracer.NativeSpan(options);
      spans.push(span);
      return span;
    },
  });
  const value = yield* effect.pipe(Effect.withTracer(tracer));
  return { spans, value };
});

describe('tracing: parseXml()', () => {
  it.effect('creates a span named for the operation', () =>
    Effect.gen(function* () {
      const { spans } = yield* traced(parseXml('<r><a>1</a></r>'));
      expect(Option.isSome(Array.findFirst(spans, span => span.name === 'XmlCodec.parseXml'))).toBe(true);
    })
  );

  it.effect('records the document length, so a slow parse is attributable to its input', () =>
    Effect.gen(function* () {
      const text = '<r><a>1</a></r>';
      const { spans } = yield* traced(parseXml(text));
      expect(Option.getOrUndefined(Array.findFirst(spans, span => span.name === 'XmlCodec.parseXml'))?.attributes.get('xml.length')).toBe(
        text.length
      );
    })
  );

  it.effect('ends the span even when the parse fails, so a failed parse is still in the trace', () =>
    Effect.gen(function* () {
      const spans: Array<Tracer.NativeSpan> = [];
      const tracer = Tracer.make({
        span(options) {
          const span = new Tracer.NativeSpan(options);
          spans.push(span);
          return span;
        },
      });
      yield* Effect.exit(parseXml('<r><a>1</b></r>').pipe(Effect.withTracer(tracer)));
      expect(
        Option.exists(
          Array.findFirst(spans, span => span.name === 'XmlCodec.parseXml'),
          span => isEnded(span.status)
        )
      ).toBe(true);
    })
  );
});
