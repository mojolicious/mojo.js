import type {UserAgentOptions, UserAgentRequestOptions, UserAgentWebSocketOptions} from './types.ts';
import type {UserAgentResponse} from './user-agent/response.ts';
import type {WebSocket} from './websocket.ts';
import http from 'node:http';
import https from 'node:https';
import {URL} from 'node:url';
import {CookieJar} from './user-agent/cookie-jar.ts';
import {HTTPTransport} from './user-agent/transport/http.ts';
import {HTTPSTransport} from './user-agent/transport/https.ts';
import {WSTransport} from './user-agent/transport/ws.ts';
import {AsyncHooks} from '@mojojs/util';
import * as yaml from 'js-yaml';
import {lookup} from 'mime-types';

interface Upload {
  content: string;
  filename: string;
  type?: string;
}

type UserAgentHook = (ua: UserAgent, ...args: any[]) => any;

/**
 * HTTP and WebSocket user-agent.
 */
class UserAgent {
  /**
   * Base URL to be used to resolve all relative request URLs with.
   */
  baseURL: string | URL | undefined;
  /**
   * Cookie jar to use.
   */
  cookieJar: CookieJar | null = new CookieJar();
  /**
   * User-agent hooks.
   */
  hooks = new AsyncHooks();
  /**
   * Transport backend to perform HTTP requests with.
   */
  httpTransport = new HTTPTransport();
  /**
   * Transport backend to perform HTTPS requests with.
   */
  httpsTransport = new HTTPSTransport();
  /**
   * Maximum number of redirects to follow, default to `0`.
   */
  maxRedirects: number;
  /**
   * Name of user-agent to send with `User-Agent` header.
   */
  name: string | undefined;
  /**
   * Transport backend to use for WebSocket connections.
   */
  wsTransport = new WSTransport();

  constructor(options: UserAgentOptions = {}) {
    const {cookieJar} = options;

    this.baseURL = options.baseURL;
    if (cookieJar !== undefined) this.cookieJar = cookieJar === null ? null : new CookieJar(cookieJar);
    this.maxRedirects = options.maxRedirects ?? 0;
    this.name = options.name;
  }

  async [Symbol.asyncDispose]() {
    await this.destroy();
  }

  /**
   * Add a hook to extend the user-agent.
   */
  addHook(name: string, fn: UserAgentHook): this {
    this.hooks.addHook(name, fn);
    return this;
  }

  /**
   * Destroy all active keep-alive connections.
   */
  async destroy(): Promise<void> {
    await this.httpTransport.destroy();
    await this.httpsTransport.destroy();
  }

  /**
   * Perform `DELETE` request.
   */
  async delete(url: string | URL, options?: UserAgentRequestOptions): Promise<UserAgentResponse> {
    return await this._requestConfig('DELETE', url, options);
  }

  /**
   * Perform `GET` request.
   */
  async get(url: string | URL, options?: UserAgentRequestOptions): Promise<UserAgentResponse> {
    return await this._requestConfig('GET', url, options);
  }

  /**
   * Perform `HEAD` request.
   */
  async head(url: string | URL, options?: UserAgentRequestOptions): Promise<UserAgentResponse> {
    return await this._requestConfig('HEAD', url, options);
  }

  /**
   * Perform `OPTIONS` request.
   */
  async options(url: string | URL, options?: UserAgentRequestOptions): Promise<UserAgentResponse> {
    return await this._requestConfig('OPTIONS', url, options);
  }

  /**
   * Perform `PATCH` request.
   */
  async patch(url: string | URL, options?: UserAgentRequestOptions): Promise<UserAgentResponse> {
    return await this._requestConfig('PATCH', url, options);
  }

  /**
   * Perform `POST` request.
   */
  async post(url: string | URL, options?: UserAgentRequestOptions): Promise<UserAgentResponse> {
    return await this._requestConfig('POST', url, options);
  }

  /**
   * Perform `PUT` request.
   */
  async put(url: string | URL, options?: UserAgentRequestOptions): Promise<UserAgentResponse> {
    return await this._requestConfig('PUT', url, options);
  }

  /**
   * Perform `QUERY` request.
   */
  async query(url: string | URL, options?: UserAgentRequestOptions): Promise<UserAgentResponse> {
    return await this._requestConfig('QUERY', url, options);
  }

  /**
   * Perform HTTP request.
   */
  async request(config: UserAgentRequestOptions): Promise<UserAgentResponse> {
    const filtered = await this._filterConfig(config);

    await this.hooks.runHook('request', this, filtered);

    if (typeof filtered.body === 'string') filtered.body = Buffer.from(filtered.body);
    if (filtered.body instanceof Uint8Array) filtered.headers['Content-Length'] = Buffer.byteLength(filtered.body);

    const transport = filtered.url.protocol === 'https:' ? this.httpsTransport : this.httpTransport;
    let res = await transport.request(filtered);

    if (this.cookieJar !== null && config.withJar !== false) {
      await this.cookieJar.storeCookies(filtered.url, res.headers.getAll('Set-Cookie'));
    }
    if (this.maxRedirects > 0) res = await this._handleRedirect(config, filtered.url, res);
    return res;
  }

  /**
   * Open WebSocket connection.
   */
  async websocket(url: string | URL, options: UserAgentWebSocketOptions = {}): Promise<WebSocket> {
    const filtered = await this._filterSharedConfig({...options, url});

    await this.hooks.runHook('websocket', this, filtered);

    filtered.url.protocol = filtered.url.protocol === 'https:' ? 'wss:' : 'ws:';
    return await this.wsTransport.connect(filtered);
  }

  async _filterConfig(config: UserAgentRequestOptions): Promise<Record<string, any>> {
    const filtered = await this._filterSharedConfig(config);

    // Body
    const hasType = hasHeader(filtered.headers, 'Content-Type');
    if (filtered.json !== undefined) {
      if (hasType === false) filtered.headers['Content-Type'] = 'application/json';
      filtered.body = JSON.stringify(filtered.json);
    } else if (filtered.yaml !== undefined) {
      if (hasType === false) filtered.headers['Content-Type'] = 'text/yaml';
      filtered.body = yaml.dump(filtered.yaml);
    } else if (filtered.form !== undefined) {
      if (hasType === false) filtered.headers['Content-Type'] = 'application/x-www-form-urlencoded';
      filtered.body = new URLSearchParams(filtered.form).toString();
    } else if (filtered.formData !== undefined) {
      const multipart = new Response(this._formData(filtered.formData));
      filtered.headers['Content-Type'] = multipart.headers.get('Content-Type');
      filtered.body = Buffer.from(await multipart.arrayBuffer());
    }

    return filtered;
  }

  async _filterSharedConfig(
    options: UserAgentRequestOptions | UserAgentWebSocketOptions
  ): Promise<Record<string, any>> {
    // Copy everything that gets modified, so options can be reused for more requests
    const url = new URL(options.url ?? '/', this.baseURL);
    const config = {...options, url, headers: {...options.headers}};

    // Auth
    if ((url.username !== '' || url.password !== '') && config.auth === undefined) {
      config.auth = decodeURIComponent(`${url.username}:${url.password}`);
    }

    // Query
    if (config.query !== undefined) {
      const params = url.searchParams;
      for (const [name, value] of Object.entries(config.query)) {
        params.append(name, value as string);
      }
    }

    // Headers
    if (this.name !== undefined) config.headers['User-Agent'] = this.name;
    if (hasHeader(config.headers, 'Accept-Encoding') === false) config.headers['Accept-Encoding'] = 'gzip';
    if (this.cookieJar !== null && config.withJar !== false) {
      const cookies = await this.cookieJar.loadCookies(config.url);
      if (cookies !== null) config.headers.Cookie = cookies;
    }

    return config;
  }

  _formData(values: Record<string, string | Upload> | FormData = {}): FormData {
    if (values instanceof FormData) return values;

    const form = new FormData();
    for (const [name, value] of Object.entries(values)) {
      if (typeof value === 'string') {
        form.append(name, value);
      } else if (typeof value === 'object' && value !== null) {
        form.append(
          name,
          new Blob([value.content], {type: value.type ?? (lookup(value.filename) || 'application/octet-stream')}),
          value.filename
        );
      }
    }
    return form;
  }

  async _handleRedirect(config: Record<string, any>, base: URL, res: UserAgentResponse): Promise<UserAgentResponse> {
    const redirected: number = config.redirected ?? 0;
    if (redirected >= this.maxRedirects) return res;

    const location = res.get('Location');
    if (location === null) return res;
    const url = new URL(location, base);

    // Credentials must not leak to other hosts (header names are case-insensitive)
    const remove = ['authorization', 'cookie', 'host', 'proxy-authorization', 'referer'];
    const headers: Record<string, string> = {...config.headers};

    // Plain agents only support one protocol, but others could be proxies that must not be bypassed
    const isPlain = [http.Agent, https.Agent].includes(config.agent?.constructor);
    const agent = isPlain === true && url.protocol !== base.protocol ? undefined : config.agent;

    // New followup request
    if (res.statusCode === 301 || res.statusCode === 302 || res.statusCode === 303) {
      for (const name of Object.keys(headers)) {
        const lowerCase = name.toLowerCase();
        if (remove.includes(lowerCase) || lowerCase.startsWith('content-')) delete headers[name];
      }

      const newConfig = {
        agent,
        ca: config.ca,
        headers,
        insecure: config.insecure,
        method: res.statusCode === 303 || config.method === 'POST' ? 'GET' : config.method,
        redirected: redirected + 1,
        servername: config.servername,
        signal: config.signal,
        socketPath: config.socketPath,
        url,
        withJar: config.withJar
      };
      return this.request(newConfig);

      // Same request again
    } else if (res.statusCode === 307 || res.statusCode === 308) {
      for (const name of Object.keys(headers)) {
        if (remove.includes(name.toLowerCase())) delete headers[name];
      }

      const sameConfig = {
        ...config,
        agent,
        auth: undefined,
        headers,
        query: undefined,
        redirected: redirected + 1,
        url
      };
      return this.request(sameConfig);
    }

    return res;
  }

  async _requestConfig(
    method: string,
    url: string | URL = '/',
    options?: UserAgentRequestOptions
  ): Promise<UserAgentResponse> {
    return await this.request({url, method, ...options});
  }
}

// Header names are case-insensitive
function hasHeader(headers: Record<string, string>, name: string): boolean {
  const lowerCase = name.toLowerCase();
  return Object.keys(headers).some(key => key.toLowerCase() === lowerCase && headers[key] !== undefined);
}

export {UserAgent};
