import type {SSEEvent} from '../types.ts';
import type {Readable} from 'node:stream';
import {Body} from '../body.ts';
import {parseEvent} from '../sse.ts';

interface UserAgentResponseOptions {
  body: Readable;
  headers: string[];
  httpVersion: string;
  statusCode: number;
  statusMessage: string;
}

/**
 * User-agent response class for Node.js.
 */
export class UserAgentResponse extends Body {
  /**
   * HTTP version.
   */
  httpVersion: string;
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

  constructor(options: UserAgentResponseOptions) {
    super(options.headers, options.body);
    this.httpVersion = options.httpVersion;
    this.statusCode = options.statusCode;
    this.statusMessage = options.statusMessage;
  }

  /**
   * Check if response has a `4xx` response status code.
   * @example
   * if (res.isClientError) console.log('Something is wrong with the request');
   */
  get isClientError(): boolean {
    const {statusCode} = this;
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
   * @example
   * // Redirects are not followed by default
   * if (res.isRedirect) console.log(res.get('Location'));
   */
  get isRedirect(): boolean {
    const {statusCode} = this;
    return statusCode >= 300 && statusCode <= 399;
  }

  /**
   * Check if response has a `5xx` response status code.
   * @example
   * if (res.isServerError) console.log('Try again later');
   */
  get isServerError(): boolean {
    const {statusCode} = this;
    return statusCode >= 500 && statusCode <= 599;
  }

  /**
   * Check if response has a `2xx` response status code.
   * @example
   * const data = res.isSuccess ? await res.json() : null;
   */
  get isSuccess(): boolean {
    const {statusCode} = this;
    return statusCode >= 200 && statusCode <= 299;
  }

  /**
   * Get async iterator for Server-Sent Events from response body. Note that this method is EXPERIMENTAL and might
   * change without warning!
   * @example
   * // Iterate over events
   * for await (const {id, type, text} of res.sse()) {
   *   console.log(`${type}: ${text}`);
   * }
   */
  async *sse(): AsyncIterableIterator<SSEEvent> {
    const decoder = new TextDecoder();
    let buffer = '';
    for await (const chunk of this.createReadStream()) {
      // The end of an event has up to three characters, and could have been cut off
      const offset = buffer.length - 2;
      buffer += decoder.decode(chunk, {stream: true});
      let [event, rest] = parseEvent(buffer, offset);
      while (event !== null) {
        yield event;
        [event, rest] = parseEvent(rest);
      }
      buffer = rest;
    }
  }

  /**
   * Get `Content-Type` header value, or `null` if there is none.
   * @example
   * // "text/html;charset=UTF-8"
   * const type = res.type;
   */
  get type(): string | null {
    return this.get('Content-Type');
  }
}
