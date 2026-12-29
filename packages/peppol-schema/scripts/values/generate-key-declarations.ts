import { Array, Effect, Schema, String } from 'effect';

const jsonString = Schema.fromJsonString(Schema.Unknown);

function formatStringLiteral(value: string | number): string {
  return Effect.runSync(Schema.encodeEffect(jsonString)(value));
}

/**
 * @description The file-wide `oxlint-disable` header is only needed when the generated keys trip a rule themselves: `array-type` on the `[string,
 * ...string[]]` tuple past ten keys, or `sort-keys` on an unsorted record of five or more keys.
 */
export function oxlintDisableHeader(keys: ReadonlyArray<string | number>): string {
  const values = Array.map(keys, key => String.String(key));
  const sorted = Array.every(values, (value, index) => {
    if (index === 0) return true;
    const previous = values[index - 1];
    return previous === undefined ? true : String.localeCompare(value, ['en'], { numeric: true })(previous) <= 0;
  });

  // shortcut: only mirrors the array-type and sort-keys rules; a code name with irregular whitespace or a hand-escaped regex needs the header again
  return values.length > 10 || (values.length >= 5 && !sorted) ? '// oxlint-disable\n' : '';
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
  const asConst = keys.length <= 10 ? 'as const' : 'as [string, ...string[]]';

  return `/**
 * Keys of {@link ${variableName}}.
 */
export type ${String.capitalize(keysName)} = ${union};

/**
 * Keys of {@link ${variableName}}.
 */
export const ${keysName} = [
${tuple}
]${asConst};`;
}
