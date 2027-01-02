import type {Context} from '../context.ts';
import type {CookieOptions} from '../types.ts';
import type {WebSocket} from '../websocket.ts';
import type {PassThrough, Stream} from 'node:stream';
import {Headers} from '../headers.ts';
import {stringifyCookie} from './cookie.ts';

type AcceptWebSocket = (jsonMode: boolean) => Promise<WebSocket>;
type SendResponse = (res: ServerResponse, body?: string | Buffer | Stream) => void;

/**
 * Server response class, available as `ctx.res`.
 */
export class ServerResponse {
  /**
   * Response headers.
   * @example
   * // Remove a header
   * ctx.res.headers.remove('X-Test');
   */
  headers = new Headers();
  /**
   * Check if response has already been sent.
   * @example
   * // Make sure there is a response
   * if (ctx.res.isSent === false) await ctx.render({text: 'Hello Mojo!'});
   */
  isSent = false;
  /**
   * Response status code, defaults to `200`.
   * @example
   * // Log failed requests
   * app.addContextHook('send:before', async ctx => {
   *   if (ctx.res.statusCode >= 500) ctx.log.error(`Request failed: ${ctx.req.url}`);
   * });
   */
  statusCode = 200;
  /**
   * Response status message, defaults to the standard message for the status code.
   */
  statusMessage: string | null = null;

  _acceptWebSocket: AcceptWebSocket | undefined;
  _ctx: WeakRef<Context> | undefined = undefined;
  _sendResponse: SendResponse;
  // Shared with mounted applications
  _sse: PassThrough | undefined = undefined;

  constructor(sendResponse: SendResponse, acceptWebSocket?: AcceptWebSocket) {
    this._acceptWebSocket = acceptWebSocket;
    this._sendResponse = sendResponse;
  }

  /**
   * Append header value.
   * @example
   * ctx.res.append('Vary', 'Accept-Encoding');
   */
  append(name: string, value: string) {
    this.headers.append(name, value);
    return this;
  }

  /**
   * Bind context to response, used by servers.
   */
  bindContext(ctx: Context): void {
    this._ctx = new WeakRef(ctx);
  }

  /**
   * Set `Content-Length` header, not required for responses with a string or `Buffer` object as body.
   * @example
   * ctx.res.length(12);
   */
  length(len: number): this {
    return this.set('Content-Length', len.toString());
  }

  /**
   * Send response, with a string, `Buffer` object, stream or nothing at all as body.
   * @example
   * // Send response with a string as body
   * await ctx.res.status(200).type('text/plain').send('Hello World!');
   *
   * // Send response with a stream as body
   * await ctx.res.type('text/csv').send(ctx.home.child('data.csv').createReadStream());
   *
   * // Send response without a body
   * await ctx.res.status(204).send();
   */
  async send(body?: string | Buffer | Stream): Promise<void> {
    this.isSent = true;

    const ctxRef = this._ctx;
    if (ctxRef === undefined) return;
    const ctx = ctxRef.deref();
    if (ctx === undefined) return;

    const app = ctx.app;
    const newBody = await app.hooks.runHook('send:before', ctx, body);
    if (newBody !== undefined) body = newBody;

    if (ctx.isSessionActive === true) await app.session.store(ctx, await ctx.session());

    this._sendResponse(this, body);
  }

  /**
   * Set HTTP header for response.
   * @example
   * ctx.res.set('Cache-Control', 'public, max-age=300');
   */
  set(name: string, value: string): this {
    this.headers.set(name, value);
    return this;
  }

  /**
   * Set cookie value.
   * @example
   * ctx.res.setCookie('theme', 'dark', {path: '/'});
   *
   * // Remove cookie by setting an expiration date in the past
   * ctx.res.setCookie('theme', '', {path: '/', expires: new Date(1)});
   */
  setCookie(name: string, value: string, options: CookieOptions): this {
    return this.append('Set-Cookie', stringifyCookie(name, value, options));
  }

  /**
   * Set response status code, and optionally a custom status message.
   * @example
   * ctx.res.status(404);
   *
   * // Custom status message
   * ctx.res.status(289, 'Custom Status');
   */
  status(code: number, message?: string): this {
    this.statusCode = code;
    if (message !== undefined) this.statusMessage = message;
    return this;
  }

  /**
   * Set `Content-Type` header.
   * @example
   * ctx.res.type('application/pdf');
   */
  type(type: string): this {
    return this.set('Content-Type', type);
  }

  /**
   * Prepare response headers for WebSocket handshake, used by servers.
   */
  async upgrade(): Promise<void> {
    // Mounted applications share the response, and have already stored their session
    if (this.isSent === true) return;
    this.isSent = true;

    const ctx = this._ctx?.deref();
    if (ctx?.isSessionActive === true) await ctx.app.session.store(ctx, await ctx.session());
  }
}
