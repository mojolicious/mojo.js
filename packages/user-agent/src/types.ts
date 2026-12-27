import type {UserAgentHeaders} from './headers.ts';
import type {BrowserResponse} from './response/browser.ts';

/**
 * Transport backend for HTTP requests.
 */
export interface HTTPTransport {
  /**
   * Perform HTTP request.
   */
  request: (options: UserAgentRequestOptions) => Promise<BrowserResponse>;
}

/**
 * Options for new user-agents.
 */
export interface UserAgentOptions {
  /**
   * Base URL to be used to resolve all relative request URLs with.
   */
  baseURL?: string | URL;
  /**
   * Name of user-agent to send with `User-Agent` header.
   */
  name?: string;
}

/**
 * Options for HTTP requests.
 */
export interface UserAgentRequestOptions {
  /**
   * Basic authentication credentials, like `user:password`.
   */
  auth?: string;
  /**
   * Request body.
   */
  body?: string | Uint8Array<ArrayBuffer> | Blob;
  /**
   * Key/value pairs to be sent in `application/x-www-form-urlencoded` format.
   */
  form?: Record<string, string>;
  /**
   * Key/value pairs and file uploads, or a `FormData` object, to be sent in `multipart/form-data` format. File uploads
   * are objects with `content`, `filename` and optional `type` values.
   */
  formData?: Record<string, string | {content?: string | Blob; filename?: string; type?: string}> | FormData;
  /**
   * Headers to include in request.
   */
  headers?: Record<string, string>;
  /**
   * Data structure to be sent in JSON format.
   */
  json?: any;
  /**
   * HTTP method for request.
   */
  method?: string;
  /**
   * Key/value pairs to be sent with the query string.
   */
  query?: Record<string, string>;
  /**
   * Signal to abort the request.
   */
  signal?: AbortSignal;
  /**
   * URL of request target, can be relative to the `baseURL` of the user-agent.
   */
  url?: string | URL;
}

export interface ResponseOptions {
  body: ReadableStream<Uint8Array> | null;
  headers: UserAgentHeaders;
  statusCode: number;
  statusMessage: string;
}

export interface WebResponse {
  body: ReadableStream<Uint8Array> | null;
  headers: WebHeaders;
  status: number;
  statusText: string;
}

export interface WebHeaders {
  forEach: (fn: (value: string, key: string) => void) => void;
}
