import type {WebHeaders} from './types.ts';
import {headerParams} from '@mojojs/util';

type HeaderBuffer = Record<string, {normalCase: string; values: string[]}>;

const HOP_BY_HOP = [
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade'
];

/**
 * HTTP header class, header names are case-insensitive.
 */
export class UserAgentHeaders {
  _headers?: HeaderBuffer;
  _init: string[];

  constructor(init: string[] = []) {
    this._init = init;
  }

  /**
   * Append value to header, or set it if it does not exist yet.
   * @example
   * // "Accept, Accept-Encoding"
   * headers.set('Vary', 'Accept');
   * headers.append('Vary', 'Accept-Encoding');
   * headers.get('Vary');
   */
  append(name: string, value: string): this {
    const lowerCase = name.toLowerCase();
    const headers = this._getHeaders();
    if (headers[lowerCase] === undefined) return this.set(name, value);
    checkValue(name, value);

    if (lowerCase === 'set-cookie') {
      headers[lowerCase].values.push(value);
    } else {
      headers[lowerCase].values = [[...headers[lowerCase].values, value].join(', ')];
    }

    return this;
  }

  /**
   * Clone headers.
   * @example
   * // Change a copy
   * const copy = headers.clone().set('X-Test', 'works');
   */
  clone(): UserAgentHeaders {
    return new UserAgentHeaders(this.toArray());
  }

  /**
   * Remove hop-by-hop headers that should not be retransmitted, like `Connection` and `Transfer-Encoding`.
   * @example
   * // Prepare headers for a forwarded request
   * const forward = headers.clone().dehop().toObject();
   */
  dehop(): this {
    const headers = this._getHeaders();
    HOP_BY_HOP.forEach(name => delete headers[name]);
    return this;
  }

  /**
   * Create headers from Fetch API headers.
   * @example
   * const res = await fetch('https://mojolicious.org');
   * const headers = UserAgentHeaders.fromWeb(res.headers);
   */
  static fromWeb(headers: WebHeaders): UserAgentHeaders {
    const init: string[] = [];
    headers.forEach((value, key) => init.push(key, value));
    return new UserAgentHeaders(init);
  }

  /**
   * Get header value, multiple values are joined with `, `. Returns `null` if the header does not exist.
   * @example
   * // "text/html"
   * headers.set('Content-Type', 'text/html');
   * headers.get('content-type');
   */
  get(name: string): string | null {
    const header = this._getHeaders()[name.toLowerCase()];
    if (header === undefined) return null;
    return header.values.join(', ');
  }

  /**
   * Get all header values individually.
   * @example
   * // ["a=1","b=2"]
   * headers.append('Set-Cookie', 'a=1');
   * headers.append('Set-Cookie', 'b=2');
   * headers.getAll('Set-Cookie');
   */
  getAll(name: string): string[] {
    const values = this._getHeaders()[name.toLowerCase()]?.values ?? [];
    return [...values];
  }

  /**
   * Get web links from `Link` header according to RFC5988.
   * @see http://tools.ietf.org/html/rfc5988
   * @example
   * // Extract information about next page
   * const {link, title} = headers.getLinks().next;
   */
  getLinks(): Record<string, Record<string, string>> {
    const data: Record<string, Record<string, string>> = {};

    let value = this.get('Link') ?? '';
    while (value.length > 0) {
      const linkMatch = value.match(/^[,\s]*<(.+?)>(.+)$/);
      if (linkMatch === null) break;
      const link = linkMatch[1];
      const {params, remainder} = headerParams(linkMatch[2]);
      value = remainder;
      if (params.rel !== undefined) data[params.rel] ??= {...params, link};
    }

    return data;
  }

  /**
   * Remove header.
   * @example
   * headers.remove('Server');
   */
  remove(name: string): this {
    delete this._getHeaders()[name.toLowerCase()];
    return this;
  }

  /**
   * Set header value, and replace existing ones.
   * @example
   * headers.set('Cache-Control', 'public, max-age=300');
   */
  set(name: string, value: string): this {
    checkValue(name, value);
    const lowerCase = name.toLowerCase();
    this._getHeaders()[lowerCase] = {normalCase: name, values: [value]};
    return this;
  }

  /**
   * Set web links to `Link` header according to RFC5988.
   * @see http://tools.ietf.org/html/rfc5988
   * @example
   * // Link to next and previous page
   * headers.setLinks({next: 'http://example.com/foo', prev: 'http://example.com/bar'});
   */
  setLinks(links: Record<string, string>): this {
    const value = Object.entries(links)
      .map(([rel, link]: [string, string]) => `<${link}>; rel="${rel}"`)
      .join(', ');
    return this.set('Link', value);
  }

  /**
   * Convert headers into a plain array of alternating names and values.
   * @example
   * // ["Accept","text/html","X-Test","works"]
   * headers.set('Accept', 'text/html').set('X-Test', 'works');
   * headers.toArray();
   */
  toArray(): string[] {
    const array = [];

    for (const header of Object.values(this._getHeaders())) {
      for (const value of header.values) {
        array.push(header.normalCase, value);
      }
    }

    return array;
  }

  /**
   * Convert headers into a plain object.
   * @example
   * // {"Accept":"text/html"}
   * headers.set('Accept', 'text/html');
   * headers.toObject();
   */
  toObject(): Record<string, string> {
    const object: Record<string, string> = {};
    for (const header of Object.values(this._getHeaders())) {
      object[header.normalCase] = header.values.join(', ');
    }
    return object;
  }

  /**
   * Convert headers to string, in the format used by HTTP/1.1 messages.
   * @example
   * // "Accept: text/html\r\n\r\n"
   * headers.set('Accept', 'text/html');
   * headers.toString();
   */
  toString(): string {
    const lines: string[] = [];

    for (const header of Object.values(this._getHeaders())) {
      for (const value of header.values) {
        lines.push(`${header.normalCase}: ${value}\r\n`);
      }
    }

    return lines.join('') + '\r\n';
  }

  _getHeaders(): HeaderBuffer {
    if (this._headers === undefined) {
      // No prototype, so names like "constructor" are just regular headers
      const headers: HeaderBuffer = (this._headers = Object.create(null) as HeaderBuffer);
      const init = this._init;
      for (let i = 0; i < init.length; i += 2) {
        const name = init[i];
        const value = init[i + 1];
        const lowerCase = name.toLowerCase();
        if (headers[lowerCase] === undefined) {
          headers[lowerCase] = {normalCase: name, values: [value]};
        } else {
          headers[lowerCase].values.push(value);
        }
      }
    }
    return this._headers;
  }
}

// Line breaks would allow for more headers to be injected
function checkValue(name: string, value: string): void {
  if (/[\r\n]/.test(value) === true) throw new Error(`Invalid characters in ${name} header`);
}
