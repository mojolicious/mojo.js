/// <reference types="node" preserve="true" />
import {ENTITIES} from './entities.ts';

// Plain JSON
export type JSONValue = string | number | boolean | null | JSONValue[] | {[key: string]: JSONValue};
export type JSONObject = {[key: string]: JSONValue};

type Hook = (...args: any[]) => any;

interface URLParts {
  authority: string;
  fragment: string;
  path: string;
  query: string;
  scheme: string;
}

// RFC 3986 (but the authority also ends at a backslash, like in browsers)
const URL_RE = /^(([^:/?#]+):)?(\/\/([^/\\?#]*))?([^?#]*)(\?([^#]*))?(#(.*))?/;

const XML_ESCAPE: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
};

const XML_UNESCAPE: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  '#39': "'"
};

// HTML character references
const ENTITY_RE = /&(?:#([0-9]{1,7}|[xX][0-9a-fA-F]{1,6});|([A-Za-z0-9]{1,31}[;=]?))/g;

// Numeric character references to C1 controls are remapped through windows-1252 (WHATWG HTML)
const C1: Record<number, number> = {
  0x80: 0x20ac,
  0x82: 0x201a,
  0x83: 0x0192,
  0x84: 0x201e,
  0x85: 0x2026,
  0x86: 0x2020,
  0x87: 0x2021,
  0x88: 0x02c6,
  0x89: 0x2030,
  0x8a: 0x0160,
  0x8b: 0x2039,
  0x8c: 0x0152,
  0x8e: 0x017d,
  0x91: 0x2018,
  0x92: 0x2019,
  0x93: 0x201c,
  0x94: 0x201d,
  0x95: 0x2022,
  0x96: 0x2013,
  0x97: 0x2014,
  0x98: 0x02dc,
  0x99: 0x2122,
  0x9a: 0x0161,
  0x9b: 0x203a,
  0x9c: 0x0153,
  0x9e: 0x017e,
  0x9f: 0x0178
};

const NAME_RE = new RegExp('[;\\s]*([^=;, ]+)\\s*', 'ys');
const QUOTED_RE = new RegExp('=\\s*("(?:\\\\.|[^"\\\\])*")', 'ys');
const UNQUOTED_RE = new RegExp('=\\s*([^;, ]*)', 'ys');

/**
 * Safe string that should not be escaped.
 */
export class SafeString extends String {}

/**
 * AbortController exception class.
 */
export class AbortError extends Error {
  constructor(message = 'Aborted') {
    super(message);
    this.name = 'AbortError';
  }
}

/**
 * Async hook class.
 */
export class AsyncHooks {
  _hooks: Record<string, Hook[]> = {};

  /**
   * Add hook.
   */
  addHook(name: string, fn: Hook): void {
    if (this._hooks[name] === undefined) this._hooks[name] = [];
    this._hooks[name].push(fn);
  }

  /**
   * Remove one or more hook handlers.
   */
  removeHook(name: string, fn?: Hook): void {
    const hooks = this._hooks;
    if (fn === undefined) {
      delete hooks[name];
    } else if (hooks[name] !== undefined) {
      hooks[name] = hooks[name].filter(hook => hook !== fn);
    }
  }

  /**
   * Run hook.
   */
  async runHook(name: string, ...args: any[]): Promise<any> {
    if (this._hooks[name] === undefined) return;
    return await this._prepareHook(this._hooks[name])(...args);
  }

  _prepareHook(chain: Hook[]) {
    return async function hook(...args: any[]): Promise<any> {
      for (const fn of chain) {
        const result = await Promise.resolve(fn(...args));
        if (result !== undefined) return result;
      }
    };
  }
}

/**
 * Capture STDOUT/STDERR output.
 */
export async function captureOutput(
  fn: () => Promise<void> | void,
  options: {stderr?: boolean; stdout?: boolean} = {}
): Promise<Buffer> {
  if (options.stdout === undefined) options.stdout = true;

  // Output that is still pending does not belong to us, like test results from "node:test"
  await new Promise(resolve => setTimeout(resolve));

  const output: any[] = [];
  const stdout = process.stdout;
  const stderr = process.stderr;
  const stdoutWrite = stdout.write;
  const stderrWrite = stderr.write;

  if (options.stdout === true) {
    stdout.write = (buffer: any) => {
      output.push(Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer));
      return true;
    };
  }
  if (options.stderr === true) {
    stderr.write = (buffer: any) => {
      output.push(Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer));
      return true;
    };
  }

  try {
    await fn();
  } finally {
    stdout.write = stdoutWrite;
    stderr.write = stderrWrite;
  }

  return Buffer.concat(output);
}

/**
 * CSS unescape string.
 */
export function cssUnescape(value: string): string {
  return value.replaceAll('\\n', '').replace(/\\([0-9a-fA-F]{1,6})\s?/g, cssUnescapeReplace);
}

function cssUnescapeReplace(value: string): string {
  return String.fromCharCode(parseInt(value.replaceAll('\\', ''), 16));
}

/**
 * Decode URI component, but do not throw an exception if it fails.
 */
export function decodeURIComponentSafe(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

/**
 * Escape string for use in a regular expression.
 */
export function escapeRegExp(string: string) {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Extract HTTP header field parameters until the first comma.
 */
export function headerParams(value: string): {params: Record<string, string>; remainder: string} {
  const params: Record<string, string> = {};

  const sticky = {offset: 0, value};
  while (value.length > sticky.offset) {
    const nameMatch = stickyMatch(sticky, NAME_RE);
    if (nameMatch === null) break;
    const name = nameMatch[1];

    const quotedMatch = stickyMatch(sticky, QUOTED_RE);
    if (quotedMatch !== null) {
      params[name] ??= headerUnquote(quotedMatch[1]);
      continue;
    }

    const unquotedMatch = stickyMatch(sticky, UNQUOTED_RE);
    if (unquotedMatch !== null) params[name] ??= unquotedMatch[1];
  }

  return {params, remainder: value.slice(sticky.offset)};
}

/**
 * Quote HTTP header field parameter.
 */
export function headerQuote(value: string): string {
  return '"' + value.replaceAll('\\', '\\\\').replaceAll('"', '\\"') + '"';
}

/**
 * Unquote HTTP header field parameter.
 */
export function headerUnquote(value: string): string {
  if (value.startsWith('"') !== true || value.endsWith('"') !== true) return value;
  return value.slice(1, -1).replaceAll('\\\\', '\\').replaceAll('\\"', '"');
}

/**
 * HTML unescape string, with special rules for attribute values from the HTML Living Standard.
 */
export function htmlAttrUnescape(value: string): string {
  return value.replace(ENTITY_RE, (match, point, name) => htmlEntity(point, name, true));
}

/**
 * HTML unescape string.
 */
export function htmlUnescape(value: string): string {
  return value.replace(ENTITY_RE, (match, point, name) => htmlEntity(point, name, false));
}

function htmlEntity(point: string | undefined, name: string, attr: boolean): string {
  // Code point
  if (point !== undefined) {
    const cp = point[0] === 'x' || point[0] === 'X' ? parseInt(point.slice(1), 16) : parseInt(point, 10);
    if (cp === 0 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) return '\u{FFFD}';
    return String.fromCodePoint(C1[cp] ?? cp);
  }

  // Named character reference (longest match, legacy references without ";" are restricted in attribute values)
  for (let end = name.length; end > 0; end--) {
    const prefix = name.slice(0, end);
    if (Object.hasOwn(ENTITIES, prefix) !== true) continue;
    if (attr === true && prefix.endsWith(';') !== true && /[A-Za-z0-9=]/.test(name.charAt(end)) === true) continue;
    return ENTITIES[prefix] + name.slice(end);
  }
  return `&${name}`;
}

/**
 * JSON pointers.
 */
export function jsonPointer(value: JSONValue, pointer: string): JSONValue | undefined {
  if (pointer.startsWith('/') === false) return pointer.length > 0 ? null : value;

  let data: any = value;
  for (const part of pointer.replace(/^\//, '').split('/')) {
    const unescaped = part.replaceAll('~1', '/').replaceAll('~0', '~');

    if (typeof data === 'object' && data !== null && data[unescaped] !== undefined) {
      data = data[unescaped];
    } else if (Array.isArray(data) && /^\d+$/.test(unescaped) === true) {
      data = data[parseInt(unescaped)];
    } else {
      return undefined;
    }
  }

  return data;
}

/**
 * Helper function for sticky regex matching.
 */
export function stickyMatch(
  stringWithOffset: {offset: number; value: string},
  stickyRegex: RegExp
): RegExpMatchArray | null {
  stickyRegex.lastIndex = stringWithOffset.offset;
  const match = stickyRegex.exec(stringWithOffset.value);
  if (match !== null) stringWithOffset.offset = stickyRegex.lastIndex;
  return match;
}

/**
 * Tablify data structure.
 */
export function tablify(rows: string[][] = []): string {
  const spec: number[] = [];

  const table = rows.map(row => {
    return row.map((col, i) => {
      col = `${col ?? ''}`.replace(/[\r\n]/g, '');
      if (col.length >= (spec[i] ?? 0)) spec[i] = col.length;
      return col;
    });
  });

  const lines = table.map(row => row.map((col, i) => (i === row.length - 1 ? col : col.padEnd(spec[i]))).join('  '));
  return lines.join('\n') + '\n';
}

/**
 * Escape all POSIX control characters except for `\n`.
 */
export function termEscape(value: string): string {
  return [...value]
    .map(char =>
      // eslint-disable-next-line no-control-regex
      /^[\x00-\x09\x0b-\x1f\x7f\x80-\x9f]$/.test(char) ? '\\x' + char.charCodeAt(0).toString(16).padStart(2, '0') : char
    )
    .join('');
}

/**
 * Split URL with the official regular expression.
 */
export function urlSplit(url: string): URLParts | null {
  const match = url.match(URL_RE);
  if (match === null) return null;

  return {
    scheme: match[2] ?? '',
    authority: match[4] ?? '',
    path: match[5] ?? '',
    query: match[7] ?? '',
    fragment: match[9] ?? ''
  };
}

/**
 * XML escape string, but exclude `SafeString` objects.
 */
export function xmlEscape(value: string | SafeString): string {
  if (value instanceof SafeString) return value.toString();
  if (typeof value !== 'string') value = `${value}`;
  return ('' + value).replace(/[&<>'"]/g, xmlEscapeReplace);
}
function xmlEscapeReplace(char: string): string {
  return XML_ESCAPE[char];
}

/**
 * XML unescape string.
 */
export function xmlUnescape(value: string): string {
  return value.replace(/&(amp|lt|gt|quot|apos|#39);/g, xmlUnescapeReplace);
}

function xmlUnescapeReplace(value: string, entity: string): string {
  return XML_UNESCAPE[entity];
}
