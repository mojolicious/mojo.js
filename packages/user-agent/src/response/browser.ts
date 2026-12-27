import type {ResponseOptions, WebResponse} from '../types.ts';
import type {JSONValue} from '@mojojs/util';
import {UserAgentHeaders} from '../headers.ts';
import DOM from '@mojojs/dom';

/**
 * User-agent response class for browsers.
 */
export class BrowserResponse {
  /**
   * Response body as a readable stream, or `null` if there is none.
   * @example
   * // Read body in chunks
   * const reader = res.body.getReader();
   * const {done, value} = await reader.read();
   */
  body: ReadableStream<Uint8Array> | null;
  /**
   * Response headers.
   * @example
   * // Get all headers as an object
   * const headers = res.headers.toObject();
   */
  headers: UserAgentHeaders;
  /**
   * Response status code.
   * @example
   * if (res.statusCode === 404) console.log('Not found');
   */
  statusCode: number;
  /**
   * Response status message.
   * @example
   * console.log(`${res.statusCode} ${res.statusMessage}`);
   */
  statusMessage: string;

  constructor(options: ResponseOptions) {
    this.body = options.body;
    this.headers = options.headers;
    this.statusCode = options.statusCode;
    this.statusMessage = options.statusMessage;
  }

  /**
   * Get response body as a `Uint8Array`.
   * @example
   * const bytes = await res.data();
   */
  async data(): Promise<Uint8Array> {
    const body = this.body;
    if (body === null) return new Uint8Array();
    return new Uint8Array(await new Response(body).arrayBuffer());
  }

  /**
   * Create response from a Fetch API response.
   * @example
   * const res = BrowserResponse.fromWeb(await fetch('https://mojolicious.org'));
   */
  static fromWeb(res: WebResponse): BrowserResponse {
    const headers = UserAgentHeaders.fromWeb(res.headers);
    return new this({body: res.body, headers, statusCode: res.status, statusMessage: res.statusText});
  }

  /**
   * Get response header value, or `null` if the header does not exist.
   * @example
   * const type = res.get('Content-Type');
   */
  get(name: string): string | null {
    return this.headers.get(name);
  }

  /**
   * Parse response body as HTML with `@mojojs/dom`.
   * @example
   * // Extract title
   * const dom = await res.html();
   * const title = dom.at('head > title').text();
   */
  async html(): Promise<DOM> {
    return new DOM(await this.text());
  }

  /**
   * Check if response has a `4xx` response status code.
   * @example
   * if (res.isClientError) console.log('Something is wrong with the request');
   */
  get isClientError(): boolean {
    const statusCode = this.statusCode;
    return statusCode >= 400 && statusCode <= 499;
  }

  /**
   * Check if response has a `4xx` or `5xx` response status code.
   * @example
   * if (res.isError) throw new Error(`Request failed: ${res.statusCode}`);
   */
  get isError(): boolean {
    return this.isClientError || this.isServerError;
  }

  /**
   * Check if response has a `3xx` response status code.
   */
  get isRedirect(): boolean {
    const statusCode = this.statusCode;
    return statusCode >= 300 && statusCode <= 399;
  }

  /**
   * Check if response has a `5xx` response status code.
   * @example
   * if (res.isServerError) console.log('Try again later');
   */
  get isServerError(): boolean {
    const statusCode = this.statusCode;
    return statusCode >= 500 && statusCode <= 599;
  }

  /**
   * Check if response has a `2xx` response status code.
   * @example
   * const data = res.isSuccess ? await res.json() : null;
   */
  get isSuccess(): boolean {
    const statusCode = this.statusCode;
    return statusCode >= 200 && statusCode <= 299;
  }

  /**
   * Parse response body as JSON.
   * @example
   * // Extract value
   * const data = await res.json();
   * const name = data.user.name;
   *
   * // With type
   * const user = await res.json<User>();
   */
  async json<T = JSONValue>(): Promise<T> {
    return JSON.parse(await this.text());
  }

  /**
   * Get response body as a string, the charset defaults to `utf-8`.
   * @example
   * const text = await res.text();
   *
   * // Different charset
   * const text = await res.text('iso-8859-1');
   */
  async text(charset = 'utf-8'): Promise<string> {
    return new TextDecoder(charset).decode(await this.data());
  }

  /**
   * Get `Content-Type` header value, or `null` if there is none.
   * @example
   * const type = res.type;
   */
  get type(): string | null {
    return this.get('Content-Type');
  }

  /**
   * Parse response body as XML with `@mojojs/dom`.
   * @example
   * // Extract title
   * const dom = await res.xml();
   * const title = dom.at('feed > title').text();
   */
  async xml(): Promise<DOM> {
    return new DOM(await this.text(), {xml: true});
  }
}
