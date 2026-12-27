import type {BrowserResponse} from './response/browser.ts';
import type {HTTPTransport, UserAgentOptions, UserAgentRequestOptions} from './types.ts';
import {FetchTransport} from './transport/http/fetch.ts';
import {AsyncHooks} from '@mojojs/util';

export {UserAgentHeaders} from './headers.ts';
export {BrowserResponse} from './response/browser.ts';
export type {HTTPTransport, UserAgentOptions, UserAgentRequestOptions} from './types.ts';

type UserAgentHook = (ua: BrowserUserAgent, ...args: any[]) => any;

/**
 * HTTP user-agent for browsers, based on `fetch`.
 */
export default class BrowserUserAgent {
  /**
   * Base URL to be used to resolve all relative request URLs with.
   * @example
   * ua.baseURL = 'https://mojolicious.org';
   * const res = await ua.get('/perldoc');
   */
  baseURL: string | URL | undefined;
  /**
   * User-agent hooks.
   */
  hooks = new AsyncHooks();
  /**
   * Transport backend to perform HTTP requests with.
   */
  httpTransport: HTTPTransport;
  /**
   * Name of user-agent to send with `User-Agent` header, not all browsers allow it to be changed.
   * @example
   * ua.name = 'MyBot/1.0';
   */
  name: string | undefined;

  /**
   * Create a new user-agent.
   * @example
   * const ua = new UserAgent({baseURL: location.href});
   */
  constructor(options: UserAgentOptions = {}) {
    this.baseURL = options.baseURL;
    this.name = options.name;

    this.httpTransport = new FetchTransport();
  }

  /**
   * Add a hook to extend the user-agent, `request` runs for every HTTP request.
   * @example
   * // Add a header to every HTTP request
   * ua.addHook('request', async (ua, config) => {
   *   config.headers['X-Bender'] = 'Bite my shiny metal ass!';
   * });
   */
  addHook(name: string, fn: UserAgentHook): this {
    this.hooks.addHook(name, fn);
    return this;
  }

  /**
   * Perform `DELETE` request.
   * @example
   * const res = await ua.delete('/users/23');
   */
  async delete(url: string | URL = '/', options: UserAgentRequestOptions = {}): Promise<BrowserResponse> {
    return await this.request({url, method: 'DELETE', ...options});
  }

  /**
   * Perform `GET` request.
   * @example
   * // Request with headers
   * const res = await ua.get('https://mojolicious.org', {headers: {Accept: 'text/html'}});
   * const text = await res.text();
   *
   * // Request with query parameters
   * const res = await ua.get('/search', {query: {q: 'mojo'}});
   */
  async get(url: string | URL = '/', options: UserAgentRequestOptions = {}): Promise<BrowserResponse> {
    return await this.request({url, method: 'GET', ...options});
  }

  /**
   * Perform `HEAD` request.
   * @example
   * // Check size of a file without downloading it
   * const res = await ua.head('/file.zip');
   * const size = res.get('Content-Length');
   */
  async head(url: string | URL = '/', options: UserAgentRequestOptions = {}): Promise<BrowserResponse> {
    return await this.request({url, method: 'HEAD', ...options});
  }

  /**
   * Perform `OPTIONS` request.
   * @example
   * const res = await ua.options('/users');
   * const allowed = res.get('Allow');
   */
  async options(url: string | URL = '/', options: UserAgentRequestOptions = {}): Promise<BrowserResponse> {
    return await this.request({url, method: 'OPTIONS', ...options});
  }

  /**
   * Perform `PATCH` request.
   * @example
   * const res = await ua.patch('/users/23', {json: {name: 'Leela'}});
   */
  async patch(url: string | URL = '/', options: UserAgentRequestOptions = {}): Promise<BrowserResponse> {
    return await this.request({url, method: 'PATCH', ...options});
  }

  /**
   * Perform `POST` request.
   * @example
   * // Submit a form
   * const res = await ua.post('/login', {form: {user: 'kraih', pass: 's3cret'}});
   *
   * // Send JSON
   * const res = await ua.post('/users', {json: {name: 'Bender'}});
   *
   * // Upload a file
   * const res = await ua.post('/upload', {
   *   formData: {title: 'Test', file: {content: 'Hello Mojo!', filename: 'test.txt'}}
   * });
   */
  async post(url: string | URL = '/', options: UserAgentRequestOptions = {}): Promise<BrowserResponse> {
    return await this.request({url, method: 'POST', ...options});
  }

  /**
   * Perform `PUT` request.
   * @example
   * const res = await ua.put('/users/23', {json: {name: 'Bender', role: 'robot'}});
   */
  async put(url: string | URL = '/', options: UserAgentRequestOptions = {}): Promise<BrowserResponse> {
    return await this.request({url, method: 'PUT', ...options});
  }

  /**
   * Perform `QUERY` request.
   * @example
   * const res = await ua.query('/search', {form: {q: 'mojo'}});
   */
  async query(url: string | URL = '/', options: UserAgentRequestOptions = {}): Promise<BrowserResponse> {
    return await this.request({url, method: 'QUERY', ...options});
  }

  /**
   * Perform HTTP request.
   * @example
   * // Request with custom method
   * const res = await ua.request({method: 'PROPFIND', url: '/files'});
   *
   * // Abort request if it takes longer than three seconds
   * const res = await ua.request({method: 'GET', url: '/', signal: AbortSignal.timeout(3000)});
   */
  async request(config: UserAgentRequestOptions): Promise<BrowserResponse> {
    const filtered = this._filterConfig(config);
    await this.hooks.runHook('request', this, filtered);

    // Auth (UTF-8)
    if (filtered.auth !== undefined && hasHeader(filtered.headers, 'Authorization') === false) {
      const bytes = new TextEncoder().encode(filtered.auth);
      filtered.headers.Authorization = 'Basic ' + btoa(String.fromCharCode(...bytes));
    }

    return await this.httpTransport.request(filtered);
  }

  _filterConfig(options: UserAgentRequestOptions): Record<string, any> {
    // Copy everything that gets modified, so options can be reused for more requests
    const url = new URL(options.url ?? '/', this.baseURL);
    const config = {...options, url, headers: {...options.headers}};

    // Auth (credentials are not allowed in URLs passed to fetch)
    if (url.username !== '' || url.password !== '') {
      config.auth ??= decodeURIComponent(`${url.username}:${url.password}`);
      url.username = url.password = '';
    }

    // Query
    if (config.query !== undefined) {
      const params = url.searchParams;
      for (const [name, value] of Object.entries(config.query)) {
        params.append(name, value);
      }
    }

    // Headers
    if (this.name !== undefined) config.headers['User-Agent'] = this.name;

    // Body
    const hasType = hasHeader(config.headers, 'Content-Type');
    if (config.json !== undefined) {
      if (hasType === false) config.headers['Content-Type'] = 'application/json';
      config.body = JSON.stringify(config.json);
    } else if (config.form !== undefined) {
      if (hasType === false) config.headers['Content-Type'] = 'application/x-www-form-urlencoded';
      config.body = new URLSearchParams(config.form).toString();
    } else if (config.formData !== undefined) {
      // Only "fetch" knows the boundary
      for (const name of Object.keys(config.headers)) {
        if (name.toLowerCase() === 'content-type') delete config.headers[name];
      }
    }

    return config;
  }
}

// Header names are case-insensitive
function hasHeader(headers: Record<string, string>, name: string): boolean {
  const lowerCase = name.toLowerCase();
  return Object.keys(headers).some(key => key.toLowerCase() === lowerCase && headers[key] !== undefined);
}
