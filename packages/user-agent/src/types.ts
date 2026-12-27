import type {UserAgentHeaders} from './headers.ts';
import type {BrowserResponse} from './response/browser.ts';

export interface HTTPTransport {
  request: (options: UserAgentRequestOptions) => Promise<BrowserResponse>;
}

export interface UserAgentOptions {
  baseURL?: string | URL;
  name?: string;
}

export interface UserAgentRequestOptions {
  auth?: string;
  body?: string | Uint8Array<ArrayBuffer> | Blob;
  form?: Record<string, string>;
  formData?: Record<string, string | {content?: string | Blob; filename?: string; type?: string}> | FormData;
  headers?: Record<string, string>;
  json?: any;
  method?: string;
  query?: Record<string, string>;
  signal?: AbortSignal;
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
