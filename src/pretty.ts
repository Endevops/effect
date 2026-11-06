import { Array, Record, String } from 'effect';

/**
 * @description YAML-like renderer for the public CODA model classes. Null, undefined, empty string, empty array and empty object fields are omitted.
 */

const INDENT = '  ';

const quote = (value: string): string => {
  let escaped = '';

  for (const character of value) {
    if (character === '"') escaped += '\\"';
    else if (character === '\\') escaped += '\\\\';
    else if (character === '\n') escaped += '\\n';
    else if (character === '\r') escaped += '\\r';
    else if (character === '\t') escaped += '\\t';
    else escaped += character;
  }

  return `"${escaped}"`;
};

const isEmpty = (value: unknown): boolean => {
  if (value === null || value === undefined || value === '') return true;
  if (Array.isArray(value)) return Array.every(value, isEmpty);
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return Array.every(Record.keys(record), key => isEmpty(record[key]));
  }
  return false;
};

const formatScalar = (value: unknown): string => {
  if (typeof value === 'string') {
    const plain = value === String.trim(value) && /^[A-Za-z][A-Za-z0-9 _.,:/#@()+'-]*$/.test(value) && !/^(true|false|null|undefined)$/i.test(value);
    return plain ? value : quote(value);
  }
  return globalThis.String(value);
};

const headerOf = (value: object): string => {
  const tag = (value as Record<string, unknown>)['_tag'];
  if (typeof tag === 'string') return tag;

  const name = value.constructor?.name;
  return name !== undefined && name !== 'Object' ? name : '';
};

const formatObject = (value: object, indent: number): Array<string> => {
  const lines: Array<string> = [];

  for (const [key, field] of Record.toEntries(value as Record<string, unknown>)) {
    if (key === '_tag' || isEmpty(field)) continue;
    lines.push(...formatField(key, field, indent));
  }

  return lines;
};

const formatArrayItem = (item: unknown, indent: number): Array<string> => {
  const pad = String.repeat(indent)(INDENT);

  if (typeof item === 'object' && item !== null) {
    const header = headerOf(item);
    return [...(header === '' ? [`${pad}-`] : [`${pad}- ${header}`]), ...formatObject(item, indent + 1)];
  }

  return [`${pad}- ${formatScalar(item)}`];
};

const formatField = (key: string, value: unknown, indent: number): Array<string> => {
  const pad = String.repeat(indent)(INDENT);

  if (Array.isArray(value)) {
    return [`${pad}${key}:`, ...Array.flatMap(value, item => formatArrayItem(item, indent + 1))];
  }

  if (typeof value === 'object' && value !== null) {
    const header = headerOf(value);
    return [...(header === '' ? [`${pad}${key}:`] : [`${pad}${key}: ${header}`]), ...formatObject(value, indent + 1)];
  }

  return [`${pad}${key}: ${formatScalar(value)}`];
};

const render = (value: object, header: string): string => Array.join([header, ...formatObject(value, 1)], '\n');

export const formatPretty = (value: object): string => render(value, headerOf(value));

export const formatDocument = (value: object, summary: ReadonlyArray<string>): string => render(value, `CodaDocument ${Array.join(summary, ' · ')}`);
