import type {CookieOptions} from '../types.ts';
import {decodeURIComponentSafe} from '@mojojs/util';

/**
 * Parse cookie.
 */
export function parseCookie(cookie: string): Record<string, string> {
  const values: Record<string, string> = Object.create(null);

  for (const pair of cookie.split(';')) {
    const index = pair.indexOf('=');
    if (index < 0) continue;
    const name = pair.slice(0, index).trim();
    let value = pair.slice(index + 1).trim();
    if (name === '' || value === '') continue;
    if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
    const decoded = decodeURIComponentSafe(value);
    if (decoded !== null) values[name] = decoded;
  }

  return values;
}

/**
 * Stringify cookie.
 */
export function stringifyCookie(name: string, value: string, options: CookieOptions = {}): string {
  // Browsers would treat everything after a semicolon as attributes
  for (const part of [name, options.domain, options.path]) {
    if (part?.includes(';') === true) throw new Error(`Invalid characters in cookie "${name}"`);
  }

  const cookie: string[] = [name + '=' + encodeURIComponent(value)];

  if (options.domain !== undefined) cookie.push(`Domain=${options.domain}`);
  if (options.expires !== undefined) cookie.push(`Expires=${options.expires.toUTCString()}`);
  if (options.httpOnly === true) cookie.push('HttpOnly');
  if (options.maxAge !== undefined) cookie.push(`Max-Age=${options.maxAge}`);
  if (options.path !== undefined) cookie.push(`Path=${options.path}`);

  const {sameSite} = options;
  if (sameSite !== undefined) {
    if (sameSite === 'lax') {
      cookie.push('SameSite=Lax');
    } else if (sameSite === 'strict') {
      cookie.push('SameSite=Strict');
    } else if (sameSite === 'none') {
      cookie.push('SameSite=None');
    }
  }

  if (options.partitioned === true) cookie.push('Partitioned');
  if (options?.secure === true) cookie.push('Secure');

  return cookie.join('; ');
}
