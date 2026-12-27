import type {ServerRequestOptions} from '../types.ts';
import {Params} from '../body/params.ts';
import {Body} from '../body.ts';
import {parseCookie} from '../server/cookie.ts';
import {decodeURIComponentSafe} from '@mojojs/util';

// Official regex from RFC 3986
const URL_RE = /^(([^:/?#]+):)?(\/\/([^/?#]*))?([^?#]*)(\?([^#]*))?(#(.*))?/;

let requestId = 0;

/**
 * Server request class, available as `ctx.req`.
 */
export class ServerRequest extends Body {
  /**
   * Request base path, the prefix of a mounted application.
   */
  basePath = '';
  /**
   * Check if underlying socket was encrypted with TLS.
   */
  isSecure: boolean;
  /**
   * Check if request is a WebSocket handshake.
   */
  isWebSocket: boolean;
  /**
   * HTTP request method.
   * @example
   * // Only allow safe methods
   * if (ctx.req.method !== 'GET' && ctx.req.method !== 'HEAD') return ctx.render({text: 'Read-only', status: 405});
   */
  method: string | null;
  /**
   * Request path, percent-encoded characters have already been decoded.
   * @example
   * // Protect a whole section of the application
   * app.addContextHook('dispatch:before', async ctx => {
   *   if (ctx.req.path.startsWith('/admin/') && ctx.req.ip !== '127.0.0.1') return ctx.notFound();
   * });
   */
  path = '/';
  /**
   * Peer address, can be the address of a reverse proxy. See `ip` for the address of the client.
   */
  remoteAddress: string | null;
  /**
   * Reasonably unique request id, also used for log messages.
   * @example
   * // Let the client know about the request id
   * ctx.res.set('X-Request-Id', ctx.req.requestId);
   */
  requestId: string;
  /**
   * Check if reverse proxy support is activated.
   */
  reverseProxy: boolean;
  /**
   * Request target exactly as it has been received, usually the path with query string.
   * @example
   * // Remember current page
   * const session = await ctx.session();
   * session.lastPage = ctx.req.url;
   */
  url: string | null;

  _cookies: Record<string, string> | undefined = undefined;
  _ip: string | null | undefined = undefined;
  _protocol: string | undefined = undefined;
  _query: Params | undefined = undefined;
  _userinfo: string | null | undefined = undefined;

  constructor(options: ServerRequestOptions) {
    super(options.headers, options.body);

    this.method = options.method ?? null;
    const url = (this.url = options.url ?? null);

    // Targets like "//example.com/foo" are paths too, and not URLs without protocol
    const path = url?.startsWith('/') === true ? url.split(/[?#]/, 1)[0] : (url ?? '').match(URL_RE)?.[5];
    this.path = decodeURIComponentSafe(path ?? '') ?? path ?? '';

    this.isWebSocket = options.isWebSocket;
    this.isSecure = options.isSecure;

    requestId = (requestId + 1) & 2147483647;
    this.requestId = `${process.pid}-${requestId.toString(36).padStart(6, '0')}`;

    this.remoteAddress = options.remoteAddress ?? null;
    this.reverseProxy = options.reverseProxy;
  }

  /**
   * Server base URL, from the request protocol and `Host` header.
   * @example
   * // Build an absolute URL
   * const url = `${ctx.req.baseURL}/index.html`;
   */
  get baseURL(): string {
    return `${this.protocol}://${this.get('Host') ?? ''}`;
  }

  /**
   * Get cookie value, or `null` if the cookie does not exist.
   * @example
   * const theme = ctx.req.getCookie('theme') ?? 'light';
   */
  getCookie(name: string): string | null {
    if (this._cookies === undefined) {
      const header = this.get('Cookie');
      this._cookies = header === null ? {} : parseCookie(header);
    }
    return this._cookies[name] ?? null;
  }

  /**
   * Remote IP address. Uses the last value of the `X-Forwarded-For` header if reverse proxy support is activated.
   * @example
   * ctx.log.debug(`Request from ${ctx.req.ip}`);
   */
  get ip(): string | null {
    if (this._ip === undefined) {
      this._ip = this.remoteAddress;
      if (this.reverseProxy === true) {
        const forwarded = this.get('X-Forwarded-For');
        if (forwarded !== null) {
          const last = forwarded.split(/[,\s]/).pop();
          if (last !== undefined && last !== '') this._ip = last;
        }
      }
    }

    return this._ip;
  }

  /**
   * Request protocol. Uses the `X-Forwarded-Proto` header value if reverse proxy support is activated.
   * @example
   * // Redirect to HTTPS
   * if (ctx.req.protocol !== 'https') {
   *   return ctx.redirectTo(`https://${ctx.req.get('Host')}${ctx.req.url}`, {status: 308});
   * }
   */
  get protocol(): string {
    if (this._protocol === undefined) {
      this._protocol = this.isSecure ? 'https' : 'http';
      if (this.reverseProxy === true) {
        const forwarded = this.get('X-Forwarded-Proto');
        if (forwarded !== null) this._protocol = forwarded;
      }
    }

    return this._protocol;
  }

  /**
   * Query parameters.
   * @example
   * // Get a specific parameter
   * const page = ctx.req.query.get('page') ?? '1';
   */
  get query(): Params {
    if (this._query === undefined) {
      const url = this.url ?? '';
      if (url.includes('?') === true) {
        const match = url.match(URL_RE);
        this._query = match !== null ? new Params(match[7]) : new Params();
      } else {
        this._query = new Params();
      }
    }
    return this._query;
  }

  /**
   * Basic authentication credentials from the `Authorization` header, or `null` if there are none.
   * @example
   * // Check credentials
   * if (ctx.req.userinfo !== 'Bender:rocks') {
   *   ctx.res.set('WWW-Authenticate', 'Basic');
   *   return ctx.render({text: 'Authentication required!', status: 401});
   * }
   */
  get userinfo(): string | null {
    if (this._userinfo === undefined) {
      this._userinfo = null;
      const auth = this.get('Authorization');
      if (auth !== null) {
        const match = auth.match(/^\s*Basic\s+(.+)$/i);
        if (match !== null) this._userinfo = Buffer.from(match[1], 'base64').toString();
      }
    }

    return this._userinfo;
  }
}
