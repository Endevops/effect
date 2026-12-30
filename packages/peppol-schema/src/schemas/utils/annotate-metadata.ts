import * as Schema from 'effect/Schema';

// Widening `Type` to `unknown` lets documentation examples be written in their
// literal/documented form even when the schema's decoded type is branded or opaque.
// `Rebuild` is kept so the piped schema keeps its exact type.
type MetadataSchema<S extends Schema.Top> = Schema.Top & { readonly Rebuild: S['Rebuild'] };

/**
 * @description Pipeable counterpart of `Schema.annotate` for documentation metadata whose `examples` are written as plain literals rather than
 * nominal (branded or opaque) decoded values. Runtime behavior is identical to `Schema.annotate`.
 */
export const annotateMetadata =
  (annotations: Schema.Annotations.Bottom<unknown, readonly []>) =>
  <S extends Schema.Top>(self: S): S['Rebuild'] =>
    Schema.annotate<MetadataSchema<S>>(annotations)(self);
