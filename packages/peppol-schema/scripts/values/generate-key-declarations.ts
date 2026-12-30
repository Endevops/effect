import * as Array from 'effect/Array';
import * as Effect from 'effect/Effect';
import * as Schema from 'effect/Schema';
import * as String from 'effect/String';

const jsonString = Schema.fromJsonString(Schema.Unknown);

function formatStringLiteral(value: string | number): string {
  return Effect.runSync(Schema.encodeEffect(jsonString)(value));
}

export function generateKeyDeclarations({
  variableName,
  keysName,
  keys,
}: {
  variableName: string;
  keysName: string;
  keys: ReadonlyArray<string | number>;
}): string {
  const union = Array.join(
    Array.map(keys, key => formatStringLiteral(String.String(key))),
    ' | '
  );
  const tuple = Array.join(
    Array.map(keys, key => `  ${formatStringLiteral(String.String(key))},`),
    '\n'
  );
  const annotation = keys.length <= 10 ? '' : ': [string, ...Array<string>]';
  const assertion = keys.length <= 10 ? ' as const' : '';

  return `/**
 * Keys of {@link ${variableName}}.
 */
export type ${String.capitalize(keysName)} = ${union};

/**
 * Keys of {@link ${variableName}}.
 */
export const ${keysName}${annotation} = [
${tuple}
]${assertion};`;
}
