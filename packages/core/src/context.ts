import type {App} from './app.ts';
import type {ChildLogger} from './logger.ts';
import type {Plan} from './router/plan.ts';
import type {ServerRequest} from './server/request.ts';
import type {ServerResponse} from './server/response.ts';
import type {
  BackendInfo,
  MojoAction,
  MojoContext,
  MojoModels,
  MojoRenderOptions,
  MojoURLOptions,
  ScopedNestedHelpers,
  SessionData,
  SSEEvent,
  UploadOptions,
  ValidatorFunction
} from './types.ts';
import type {UserAgent} from './user-agent.ts';
import type {Validation} from './validator/validation.ts';
import type {WebSocket} from './websocket.ts';
import type Path from '@mojojs/path';
import EventEmitter from 'node:events';
import querystring from 'node:querystring';
import {PassThrough} from 'node:stream';
import {Params} from './body/params.ts';
import {buildEvent} from './sse.ts';
import {SafeString} from './util.ts';

type WebSocketHandler = (ws: WebSocket) => void | Promise<void>;

interface ContextEvents {
  connection: (ws: WebSocket) => void;
  finish: () => void;
}

declare interface ContextEventEmitter {
  on: <T extends keyof ContextEvents>(event: T, listener: ContextEvents[T]) => this;
  emit: <T extends keyof ContextEvents>(event: T, ...args: Parameters<ContextEvents[T]>) => boolean;
}

const ABSOLUTE = /^[a-zA-Z][a-zA-Z0-9]*:\/\//;

/**
 * Context class, a new object is created for every HTTP request and WebSocket handshake, and passed to all actions,
 * helpers and hooks.
 */
class Context extends EventEmitter implements ContextEventEmitter {
  /**
   * Application this context belongs to.
   * @example
   * // Use application log
   * ctx.app.log.debug('Hello Mojo!');
   */
  app: App;
  /**
   * Backend information for server that received the request.
   * @example
   * // Backend name (usually "server", "cgi", or "mock")
   * const {name} = ctx.backend;
   *
   * // Use low level Node.js APIs with "server" backend
   * const {res} = ctx.backend;
   * res.writeHead(200);
   * res.end('Hello World!');
   */
  backend: BackendInfo;
  /**
   * Partial content. Always returns at least an empty string, even for sections that have not been defined with
   * `ctx.contentFor()`.
   * @example
   * // Get content for "head" section
   * const head = ctx.content.head;
   */
  content: Record<string, string> = new Proxy(
    {},
    {
      get: function (target: Record<string, string>, name: string): SafeString {
        return new SafeString(target[name] ?? '');
      }
    }
  );
  /**
   * Format for HTTP exceptions ("html", "json", or "txt"), defaults to the value of `app.exceptionFormat`.
   * @example
   * // Change exception format for all routes below "/api"
   * const api = app.under('/api', async ctx => {
   *   ctx.exceptionFormat = 'json';
   * });
   */
  exceptionFormat: string;
  /**
   * WebSocket JSON mode, activated by `ctx.accept()` and `ctx.json()`.
   */
  jsonMode = false;
  /**
   * Logger with request id.
   * @example
   * // Pass logger with context to model
   * const log = ctx.log;
   * ctx.models.users.create({name: 'kraih'}, log);
   */
  log: ChildLogger;
  /**
   * Router dispatch plan, or `null` if no route has matched yet.
   */
  plan: Plan | null = null;
  /**
   * HTTP request information.
   * @example
   * // Extract request information
   * const id      = ctx.req.requestId;
   * const method  = ctx.req.method;
   * const baseURL = ctx.req.baseURL;
   * const url     = ctx.req.url;
   * const query   = ctx.req.query;
   * const info    = ctx.req.userinfo;
   * const agent   = ctx.req.get('User-Agent');
   * const buffer  = await ctx.req.buffer();
   * const text    = await ctx.req.text();
   * const form    = await ctx.req.form();
   * const value   = await ctx.req.json();
   * const html    = await ctx.req.html();
   * const xml     = await ctx.req.xml();
   */
  req: ServerRequest;
  /**
   * HTTP response information.
   * @example
   * // Force file download by setting a response header
   * ctx.res.set('Content-Disposition', 'attachment; filename=foo.png;');
   *
   * // Make sure response is cached correctly
   * ctx.res.set('Cache-Control', 'public, max-age=300');
   * ctx.res.headers.append('Vary', 'Accept-Encoding');
   */
  res: ServerResponse;
  /**
   * Non-persistent data storage and exchange for the current request, all values are also available in templates.
   * @example
   * // Get placeholder value
   * const id = ctx.stash.id;
   *
   * // Pass a value to the template
   * ctx.stash.title = 'Hello Mojo!';
   * await ctx.render({view: 'welcome'});
   */
  stash: Record<string, any> = {};

  _flash: SessionData | undefined = undefined;
  _nestedHelpersCache: Record<string, ScopedNestedHelpers> = {};
  _params: Params | undefined = undefined;
  _session: Record<string, any> | undefined = undefined;
  _sse: PassThrough | undefined = undefined;
  _validation: Validation | undefined = undefined;
  _ws: WeakRef<WebSocket> | null = null;

  constructor(app: App, req: ServerRequest, res: ServerResponse, backend: BackendInfo) {
    super({captureRejections: true});

    this.app = app;
    this.exceptionFormat = app.exceptionFormat;
    this.req = req;
    // Mounted applications share the request, and the limit of the outer one
    if (req.maxMessageSize === undefined) req.maxMessageSize = app.maxRequestSize;
    this.res = res;
    this.res.bindContext(this);
    this.backend = backend;
    this.log = app.log.child({requestId: this.req.requestId});
  }

  [EventEmitter.captureRejectionSymbol](error: Error): void {
    (this as unknown as MojoContext).exception(error);
  }

  /**
   * Accept WebSocket connection, optionally with JSON mode and subprotocol negotiation. Response headers, cookies and the
   * session are sent with the handshake, so they have to be changed first.
   * @example
   * // Echo incoming WebSocket messages
   * const ws = await ctx.accept();
   * for await (const message of ws) {
   *   await ws.send(`echo: ${message}`);
   * }
   *
   * // Activate JSON mode
   * const ws = await ctx.accept({json: true});
   *
   * // Use the first subprotocol that has also been requested by the client
   * const ws = await ctx.accept({protocols: ['v2.proto', 'v1.proto']});
   * const protocol = ws.protocol;
   */
  async accept(options: {json?: boolean; protocols?: string[]} = {}): Promise<WebSocket> {
    if (this.ws !== null) return this.ws;

    const {res} = this;
    if (res._acceptWebSocket === undefined) throw new Error('No WebSocket handshake to accept');

    this.jsonMode = options.json ?? false;
    if (options.protocols !== undefined) this.withProtocols(...options.protocols);
    const ws = await res._acceptWebSocket(this.jsonMode);

    // Mounted applications have their own context
    if (this.isEstablished === false) this.handleUpgrade(ws);

    return ws;
  }

  /**
   * Select best possible representation for resource from `ext` stash value or `Accept` request header. Returns all
   * acceptable formats, sorted by preference, or `null` if there are none.
   * @example
   * // Check if JSON is acceptable
   * if (ctx.accepts(['json']) !== null) await ctx.render({json: {hello: 'world'}});
   *
   * // Get the preferred format
   * const formats = ctx.accepts(['html', 'json']) ?? [];
   * const format = formats[0];
   */
  accepts(allowed?: string[]): string[] | null {
    const formats = this.app.mime.detect(this.req.get('Accept') ?? '');
    const {stash} = this;
    if (typeof stash.ext === 'string') formats.unshift(stash.ext);

    if (allowed === undefined) return formats.length > 0 ? formats : null;

    const results = formats.filter(format => allowed.includes(format));
    return results.length > 0 ? results : null;
  }

  /**
   * Application config shortcut.
   * @example
   * // Longer version
   * const config = ctx.app.config;
   */
  get config(): Record<string, any> {
    return this.app.config;
  }

  /**
   * Append partial content to `ctx.content` buffers.
   * @example
   * // Add content for "head" section
   * await ctx.contentFor('head', '<link rel="icon" href="/static/favicon.ico">');
   */
  async contentFor(
    name: string,
    content: string | SafeString | Promise<string | SafeString> | (() => Promise<string | SafeString>)
  ): Promise<void> {
    this.content[name] += await (content instanceof Function ? content() : content);
  }

  /**
   * Finish Server-Sent Events response. Note that this method is EXPERIMENTAL and might change without warning!
   * @example
   * // Close connection after a single event
   * await ctx.writeSSE({text: 'Hello World!'});
   * ctx.finishSSE();
   */
  finishSSE(): void {
    this._sse?.end();
  }

  /**
   * Data storage persistent only for the next request.
   * @example
   * // Show message after redirect
   * const flash = await ctx.flash();
   * flash.message = 'User created successfully!';
   * await ctx.redirectTo('show_user', {values: {id: 23}});
   */
  async flash(): Promise<Record<string, any>> {
    if (this._flash === undefined) {
      const session = await this.session();
      this._flash = new Proxy(session, {
        get: function (target: SessionData, name: string): any {
          if (target.flash === undefined) return undefined;
          return target.flash[name];
        },
        set: function (target: SessionData, name: string, value: any): boolean {
          const nextFlash = target.nextFlash ?? {};
          nextFlash[name] = value;
          target.nextFlash = nextFlash;
          return true;
        }
      });
    }

    return this._flash;
  }

  /**
   * Handle WebSocket upgrade, used by servers.
   */
  handleUpgrade(ws: WebSocket): void {
    this._ws = new WeakRef(ws);
    this.emit('connection', ws);
    ws.on('error', error => (this as unknown as MojoContext).exception(error));
  }

  /**
   * Home directory shortcut.
   * @example
   * // Generate path
   * const path = ctx.home.child('views', 'foo', 'bar.html.tmpl');
   */
  get home(): Path {
    return this.app.home;
  }

  /**
   * Check if WebSocket connection has been accepted with `ctx.accept()`, `ctx.json()` or `ctx.plain()`.
   * @example
   * // Log rejected WebSocket handshakes
   * if (ctx.isWebSocket && ctx.isAccepted === false) ctx.log.debug('WebSocket has been rejected');
   */
  get isAccepted(): boolean {
    return this.isEstablished || this.listenerCount('connection') > 0;
  }

  /**
   * Check if WebSocket connection has been established.
   * @example
   * if (ctx.isEstablished) await ctx.ws.send('Hello Mojo!');
   */
  get isEstablished(): boolean {
    return this._ws !== null;
  }

  /**
   * Check if session is active, which is the case after `ctx.session()` or `ctx.flash()` have been called. Only active
   * sessions are stored with the response.
   * @example
   * // Avoid loading the session if it has not been used yet
   * const user = ctx.isSessionActive ? (await ctx.session()).user : null;
   */
  get isSessionActive(): boolean {
    return this._session !== undefined;
  }

  /**
   * Check if HTTP request is a WebSocket handshake.
   * @example
   * // Use the same hook for requests and WebSockets
   * app.addContextHook('dispatch:before', async ctx => {
   *   ctx.log.debug(ctx.isWebSocket ? 'WebSocket handshake' : 'HTTP request');
   * });
   */
  get isWebSocket(): boolean {
    return this.req.isWebSocket;
  }

  /**
   * Accept WebSocket connection and activate JSON mode.
   * @example
   * // Echo WebSocket messages
   * ctx.json(async ws => {
   *   for await (const data of ws) {
   *     // Add a Futurama quote to JSON objects
   *     if (typeof data === 'object') {
   *       data.quote = 'Shut up and take my money!';
   *       await ws.send(data);
   *     }
   *   }
   * });
   */
  json(fn: WebSocketHandler): this {
    this.jsonMode = true;
    return this.on('connection', fn as () => void);
  }

  /**
   * Model shortcut.
   * @example
   * // Access arbitrary model objects
   * const db = await ctx.models.pg.db();
   */
  get models(): MojoModels {
    return this.app.models;
  }

  /**
   * GET and POST parameters.
   * @example
   * // Get a specific parameter
   * const params = await ctx.params();
   * const foo = params.get('foo');
   *
   * // Ignore all empty parameters
   * const params = await ctx.params({notEmpty: true});
   */
  async params(options: UploadOptions & {notEmpty?: boolean} = {}): Promise<Params> {
    if (this._params === undefined) {
      const req = this.req;
      const params = (this._params = new Params(req.query));
      for (const [name, value] of await req.form(options)) {
        params.append(name, value);
      }
    }

    return options.notEmpty === true ? this._params.removeEmpty() : this._params;
  }

  /**
   * Accept WebSocket connection.
   * @example
   * // Echo incoming WebSocket messages
   * ctx.plain(async ws => {
   *   for await (const message of ws) {
   *     await ws.send(`echo: ${message}`);
   *   }
   * });
   */
  plain(fn: WebSocketHandler): this {
    return this.on('connection', fn as () => void);
  }

  /**
   * Send `302` redirect response.
   * @example
   * // Moved Permanently
   * await ctx.redirectTo('some_route', {status: 301});
   */
  async redirectTo(target: string, options: MojoURLOptions & {status?: number} = {}): Promise<void> {
    await this.res
      .status(options.status ?? 302)
      .set('Location', this.urlFor(target, {absolute: true, ...options}) ?? '')
      .send();
  }

  /**
   * Render dynamic content.
   * @example
   * // Render text
   * await ctx.render({text: 'Hello World!'});
   *
   * // Render JSON
   * await ctx.render({json: {hello: 'world'}});
   *
   * // Render view "users/list.*.*" and pass it a stash value
   * await ctx.render({view: 'users/list'}, {foo: 'bar'});
   */
  async render(options: MojoRenderOptions = {}, stash?: Record<string, any>): Promise<boolean> {
    const {app} = this;
    if (stash !== undefined) Object.assign(this.stash, stash);
    await app.hooks.runHook('render:before', this, options);

    const result = await app.renderer.render(this as unknown as MojoContext, options);
    if (result === null) {
      if (options.maybe !== true) throw new Error('Nothing could be rendered');
      return false;
    }

    return await app.renderer.respond(this as unknown as MojoContext, result, {status: options.status});
  }

  /**
   * Try to render dynamic content to string, takes the same options as `ctx.render()`. Returns `null` if nothing could
   * be rendered.
   * @example
   * // Render view "mails/welcome.*.*" for use in an email
   * const mail = await ctx.renderToString({view: 'mails/welcome'}, {name: 'Bender'});
   *
   * // Render inline template
   * const text = await ctx.renderToString({inline: 'Hello <%= name %>!'}, {name: 'Mojo'});
   */
  async renderToString(options: MojoRenderOptions, stash?: Record<string, any>): Promise<string | null> {
    if (typeof options === 'string') options = {view: options};
    Object.assign(this.stash, stash);
    const result = await this.app.renderer.render(this as unknown as MojoContext, options);
    return result === null ? null : result.output.toString();
  }

  /**
   * Automatically select best possible representation for resource from `ext` stash value or `Accept` request header.
   * If no representation could be found, the `any` fallback will be used, or an empty `204` response sent.
   * @example
   * // Everything else than "json" and "html" gets a "204" response
   * await ctx.respondTo({
   *   json: {json: {hello: 'world'}},
   *   html: async ctx => {
   *     await ctx.contentFor('header', '<meta name="author" content="sri">');
   *     await ctx.render({view: 'hello'}, {message: 'world'});
   *   }
   * });
   *
   * // Use a fallback for everything else than "json"
   * await ctx.respondTo({
   *   json: {json: {hello: 'world'}},
   *   any: {text: 'Hello World!'}
   * });
   */
  async respondTo(spec: Record<string, MojoAction | MojoRenderOptions>): Promise<void> {
    const formats = this.accepts() ?? [];

    let handler: MojoAction | MojoRenderOptions | undefined;
    for (const format of formats) {
      if (spec[format] === undefined) continue;
      handler = spec[format];
      break;
    }
    if (handler === undefined && spec.any !== undefined) handler = spec.any;

    if (handler === undefined) {
      await this.res.status(204).send();
    } else if (typeof handler === 'function') {
      await handler(this as unknown as MojoContext);
    } else {
      await this.render(handler);
    }
  }

  /**
   * Send static file with support for `ETag`, `If-Modified-Since` and `Range`. Note that this method does not protect
   * from traversing to parent directories.
   * @example
   * // Send a file from the application home directory
   * await ctx.sendFile(ctx.home.child('files', 'report.pdf'));
   *
   * // Send file as download
   * ctx.res.set('Content-Disposition', 'attachment; filename=report.pdf;');
   * await ctx.sendFile(ctx.home.child('files', 'report.pdf'));
   */
  async sendFile(file: Path): Promise<void> {
    return await this.app.static.serveFile(this as unknown as MojoContext, file);
  }

  /**
   * Get JSON schema validation function, for a schema or the name of a schema that has been added to `app.validator`
   * before.
   * @example
   * // Validate JSON request body
   * const validate = ctx.schema({
   *   $id: 'userForm',
   *   type: 'object',
   *   properties: {name: {type: 'string'}},
   *   required: ['name']
   * });
   * const user = await ctx.req.json();
   * const result = validate(user);
   * if (result.isValid === false) await ctx.render({json: {errors: result.errors}, status: 400});
   */
  schema(schema: Record<string, any> | string): ValidatorFunction {
    return this.app.validator.schema(schema);
  }

  /**
   * Persistent data storage for the next few requests, all session data gets serialized as JSON and stored in an
   * encrypted cookie. Note that cookies are limited to about 4096 bytes by most browsers.
   * @example
   * // Store a value in the session
   * const session = await ctx.session();
   * session.user = 'kraih';
   *
   * // Expiration in seconds from now (persists between requests)
   * session.expiration = 604800;
   *
   * // Delete the whole session by setting an expiration date in the past
   * session.expires = 1;
   */
  async session(): Promise<SessionData> {
    if (this._session === undefined) this._session = (await this.app.session.load(this)) ?? {};
    return this._session;
  }

  /**
   * HTTP/WebSocket user-agent shortcut.
   * @example
   * // Longer version
   * const ua = ctx.app.ua;
   *
   * // Get data from a web service
   * const res = await ctx.ua.get('https://example.com/data.json');
   * await ctx.render({json: await res.json()});
   */
  get ua(): UserAgent {
    return this.app.ua;
  }

  /**
   * Generate URL for route or path.
   * @example
   * // Current URL with query parameter
   * const url = ctx.urlFor('current', {query: {foo: 'bar'}});
   *
   * // URL for route with placeholder values
   * const url = ctx.urlFor('users', {values: {id: 23}});
   *
   * // Absolute URL for path with fragment
   * const url = ctx.urlFor('/some/path', {absolute: true, fragment: 'whatever'});
   */
  urlFor(target?: string, options: MojoURLOptions = {}): string {
    if (target === undefined || target === 'current') {
      if (this.plan === null) throw new Error('No current route to generate URL for');
      const result = this.plan.render(options.values);
      return this._urlForPath(result.path, result.websocket, options);
    }

    if (target.startsWith('/')) return this._urlForPath(target, false, options);
    if (ABSOLUTE.test(target)) return target;

    const route = this.app.router.lookup(target);
    if (route === null) throw new Error('No route to generate URL for');
    return this._urlForPath(route.render(options.values), route.hasWebSocket(), options);
  }

  /**
   * Generate URL for static asset, file names with checksum are found automatically.
   * @example
   * // "/static/assets/app.js"
   * const url = ctx.urlForAsset('app.js');
   */
  urlForAsset(path: string, options: MojoURLOptions = {}): string {
    return ABSOLUTE.test(path) === true ? path : this._urlForPath(this.app.static.assetPath(path), false, options);
  }

  /**
   * Generate URL for static file.
   * @example
   * // "/static/images/logo.png"
   * const url = ctx.urlForFile('images/logo.png');
   */
  urlForFile(path: string, options: MojoURLOptions = {}): string {
    return ABSOLUTE.test(path) === true ? path : this._urlForPath(this.app.static.filePath(path), false, options);
  }

  /**
   * Generate URL for route or path and preserve the current query parameters.
   * @example
   * // Remove a specific query parameter
   * const url = ctx.urlWith('current', {query: {foo: null}});
   */
  urlWith(target?: string, options: MojoURLOptions = {}): string {
    options.query = Object.fromEntries(
      Object.entries({...this.req.query.toObject(), ...(options.query ?? {})}).filter(([, v]) => v !== null)
    );

    return this.urlFor(target, options);
  }

  /**
   * Validate GET and POST parameters. The CSRF token can also be sent with an `X-CSRF-Token` header.
   * @example
   * // Validate form
   * const v = await ctx.validation();
   * v.required('name', 'trim').size(1, 20);
   * v.optional('age').num(0, 150);
   * if (v.hasError()) return ctx.render({view: 'form', status: 400});
   * const name = v.get('name');
   */
  async validation(): Promise<Validation> {
    if (this._validation === undefined) {
      const params = new Params(await this.params());
      const header = this.req.get('X-CSRF-Token');
      if (header !== null && params.has('csrf_token') === false) params.append('csrf_token', header);

      // Active sessions are stored with the response, so do not load it without a token to check
      const session = params.has('csrf_token') ? await this.session() : {};
      this._validation = this.app.validator.validation(params, session.csrfToken);
    }

    return this._validation;
  }

  /**
   * Negotiate subprotocol for WebSocket connection, has to be called before the connection is accepted with
   * `ctx.accept()`, or the action is finished. Returns the first one that has also been requested by the client, or
   * `null` if there is none.
   * @example
   * // Reject clients that do not support any of our subprotocols
   * const protocol = ctx.withProtocols('v2.proto', 'v1.proto');
   * if (protocol === null) return;
   * const ws = await ctx.accept();
   * await ws.send(`Using ${protocol}`);
   */
  withProtocols(...protocols: string[]): string | null {
    const header = this.req.get('Sec-WebSocket-Protocol') ?? '';
    const requested = header.split(',').map(protocol => protocol.trim());
    const protocol = protocols.find(protocol => requested.includes(protocol));
    if (protocol === undefined) return null;

    this.res.set('Sec-WebSocket-Protocol', protocol);
    return protocol;
  }

  /**
   * Established WebSocket connection, or `null` if there is none.
   * @example
   * // Send message if there is a connection
   * await ctx.ws?.send('Hello Mojo!');
   */
  get ws(): WebSocket | null {
    return this._ws?.deref() ?? null;
  }

  /**
   * Write Server-Sent Event, and wait for it to be written. Calling this method without an event will just send the
   * response headers and allow for events to be written later. Note that this method is EXPERIMENTAL and might change
   * without warning!
   * @example
   * // Send event with default "message" type
   * await ctx.writeSSE({text: 'Hello World!'});
   *
   * // You can send comments in regular intervals to keep the connection alive
   * await ctx.writeSSE({comment: 'Keep connection alive!'});
   *
   * // Send events with id and type
   * await ctx.writeSSE({id: 23, type: 'greeting', text: 'Hello World!'});
   * await ctx.writeSSE({id: 24, type: 'farewell', text: 'Goodbye World!'});
   * ctx.finishSSE();
   */
  async writeSSE(event?: SSEEvent): Promise<void> {
    let stream = this._sse;
    if (stream === undefined) {
      stream = this._sse = new PassThrough();
      this.on('finish', () => stream?.destroy());
      await this.res.type('text/event-stream').send(stream);
    }

    if (event === undefined || stream.destroyed === true) return;
    if (stream.write(buildEvent(event)) === true) return;

    // Wait for drain, or the connection to be closed
    await new Promise<void>(resolve => {
      const done = (): void => {
        stream.off('drain', done).off('close', done);
        resolve();
      };
      stream.on('drain', done).on('close', done);
    });
  }

  _urlForPath(path: string, isWebSocket: boolean, options: MojoURLOptions): string {
    path = this.req.basePath + (path === '' ? '/' : path);

    let queryFragment = '';
    if (options.query !== undefined && Object.keys(options.query).length > 0) {
      queryFragment = '?' + querystring.stringify(options.query);
    }

    if (options.fragment !== undefined) queryFragment += '#' + querystring.escape(options.fragment);

    // Browsers would treat everything up to the next slash as a host (they also accept backslashes and ignore tabs)
    if (options.absolute !== true && isWebSocket === false) {
      return (/^\/[\t\r\n]*[/\\]/.test(path) === true ? '/.' : '') + path + queryFragment;
    }

    const url = this.req.baseURL + path + queryFragment;
    return isWebSocket ? url.replace(/^http/, 'ws') : url;
  }
}

export {Context};
