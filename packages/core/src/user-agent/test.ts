import type {App} from '../app.ts';
import type {
  JSONValue,
  SSEEvent,
  ServerOptions,
  UserAgentOptions,
  UserAgentRequestOptions,
  UserAgentWebSocketOptions
} from '../types.ts';
import type {WebSocket} from '../websocket.ts';
import type {UserAgentResponse} from './response.ts';
import type {URL} from 'node:url';
import assert from 'node:assert/strict';
import {on} from 'node:events';
import {parseYAML} from '../yaml.ts';
import {MockUserAgent} from './mock.ts';
import DOM from '@mojojs/dom';
import {jsonPointer} from '@mojojs/util';

type SkipFunction = (...args: any[]) => any;

/**
 * Test user-agent class, failed assertions throw an `AssertionError` and work with every test framework.
 * @example
 * // Test a web application with the Node.js test runner
 * test('Example application', async t => {
 *   const ua = await app.newTestUserAgent();
 *   t.after(() => ua.stop());
 *
 *   await t.test('Index', async () => {
 *     (await ua.getOk('/')).statusIs(200).bodyLike(/mojo.js/);
 *   });
 * });
 */
export class TestUserAgent extends MockUserAgent {
  /**
   * Current HTTP response content.
   * @example
   * // Custom assertion
   * await ua.getOk('/logo.png');
   * assert.equal(ua.body.length, 1234);
   */
  body: Buffer = Buffer.from('');

  _dom: DOM | undefined = undefined;
  _finished: [number, string] | null | undefined = undefined;
  _messages: AsyncIterableIterator<JSONValue> | undefined = undefined;
  _res: UserAgentResponse | undefined = undefined;
  _sse: SSEEvent | undefined = undefined;
  _sseEvents: AsyncIterator<SSEEvent> | undefined = undefined;
  _ws: WebSocket | undefined = undefined;

  /**
   * Perform assertion with `node:assert`, can be overridden to use a different assertion library.
   * @example
   * // Use a different assertion library
   * class MyTestUserAgent extends TestUserAgent {
   *   assert(name, args, msg, skip) {
   *     myAssert[name](...args, msg);
   *   }
   * }
   */
  assert(name: string, args: any[], msg: string, skip: SkipFunction): void {
    try {
      (assert as any)[name](...args, msg);
    } catch (error: any) {
      // Failures should point to the test, not to this class
      Error.captureStackTrace(error, skip);
      throw error;
    }
  }

  /**
   * Check response content for exact match.
   * @example
   * (await ua.getOk('/')).bodyIs('Hello World!');
   */
  bodyIs(body: string): this {
    this.assert('strictEqual', [this.body.toString(), body], 'body is equal', this.bodyIs);
    return this;
  }

  /**
   * Opposite of `bodyIs`.
   * @example
   * (await ua.getOk('/')).bodyIsnt('Bye World!');
   */
  bodyIsnt(body: string): this {
    this.assert('notStrictEqual', [this.body.toString(), body], 'body is not equal', this.bodyIsnt);
    return this;
  }

  /**
   * Check response content for similar match.
   * @example
   * (await ua.getOk('/')).bodyLike(/Hello/);
   */
  bodyLike(regex: RegExp): this {
    this.assert('match', [this.body.toString(), regex], 'body is similar', this.bodyLike);
    return this;
  }

  /**
   * Opposite of `bodyLike`.
   * @example
   * (await ua.getOk('/')).bodyUnlike(/Bye/);
   */
  bodyUnlike(regex: RegExp): this {
    this.assert('doesNotMatch', [this.body.toString(), regex], 'body is not similar', this.bodyUnlike);
    return this;
  }

  /**
   * Close WebSocket connection gracefully.
   * @example
   * await ua.websocketOk('/echo');
   * await ua.closeOk(1000, 'Thanks!');
   */
  async closeOk(code: number, reason: string): Promise<void> {
    this.ws.close(code, reason);
    await this._waitFinished();
    this.assert('ok', [true], 'closed WebSocket', this.closeOk);
  }

  /**
   * Wait for WebSocket connection to be closed gracefully and check status.
   * @example
   * await ua.websocketOk('/echo');
   * await ua.sendOk('close');
   * await ua.closedOk(1000);
   */
  async closedOk(code: number): Promise<void> {
    await this._waitFinished();
    const finished = this._finished == null ? null : this._finished[0];
    this.assert('strictEqual', [finished, code], `WebSocket closed with status ${code}`, this.closedOk);
  }

  /**
   * Perform a `DELETE` request and check for transport errors.
   * @example
   * (await ua.deleteOk('/users/23')).statusIs(200);
   */
  async deleteOk(url: string | URL, options?: UserAgentRequestOptions): Promise<this> {
    return await this._requestOk(this.deleteOk, 'DELETE', url, options);
  }

  /**
   * Check if at least one HTML/XML element matches the CSS selector.
   * @example
   * (await ua.getOk('/')).elementExists('form input[name="user"]');
   */
  elementExists(selector: string): this {
    const elements = this._html.find(selector);
    this.assert('ok', [elements.length > 0], `element for selector "${selector}" exists`, this.elementExists);
    return this;
  }

  /**
   * Opposite of `elementExists`.
   * @example
   * (await ua.getOk('/')).elementExistsNot('.error');
   */
  elementExistsNot(selector: string): this {
    const elements = this._html.find(selector);
    this.assert('ok', [elements.length === 0], `no element for selector "${selector}"`, this.elementExistsNot);
    return this;
  }

  /**
   * Perform a `GET` request and check for transport errors.
   * @example
   * (await ua.getOk('/')).statusIs(200);
   *
   * // Request with headers
   * (await ua.getOk('/', {headers: {Accept: 'application/json'}})).statusIs(200);
   */
  async getOk(url: string | URL, options?: UserAgentRequestOptions): Promise<this> {
    return await this._requestOk(this.getOk, 'GET', url, options);
  }

  /**
   * Perform a `GET` request and check for transport errors, but leave the response body for Server-Sent Events. Note
   * that this method is EXPERIMENTAL and might change without warning!
   * @example
   * await ua.getSSEOk('/events');
   * (await ua.sseOk()).sseTextIs('Hello World!');
   * await ua.sseFinishOk();
   */
  async getSSEOk(url: string | URL, options?: UserAgentRequestOptions): Promise<this> {
    return await this._sseOk(this.getSSEOk, 'GET', url, options);
  }

  /**
   * Perform a `HEAD` request and check for transport errors.
   * @example
   * (await ua.headOk('/')).statusIs(200).bodyIs('');
   */
  async headOk(url: string | URL, options?: UserAgentRequestOptions): Promise<this> {
    return await this._requestOk(this.headOk, 'HEAD', url, options);
  }

  /**
   * Check if response header exists.
   * @example
   * (await ua.getOk('/')).headerExists('ETag');
   */
  headerExists(name: string): this {
    this.assert('ok', [this.res.get(name) !== null], `header "${name}" exists`, this.headerExists);
    return this;
  }

  /**
   * Opposite of `headerExists`.
   * @example
   * (await ua.getOk('/')).headerExistsNot('ETag');
   */
  headerExistsNot(name: string): this {
    this.assert('ok', [this.res.get(name) === null], `no "${name}" header`, this.headerExistsNot);
    return this;
  }

  /**
   * Check response header for exact match.
   * @example
   * (await ua.getOk('/')).headerIs('Cache-Control', 'no-cache');
   */
  headerIs(name: string, value: string): this {
    this.assert('strictEqual', [this.res.get(name), value], `${name}: ${value}`, this.headerIs);
    return this;
  }

  /**
   * Opposite of `headerIs`.
   * @example
   * (await ua.getOk('/')).headerIsnt('Cache-Control', 'no-cache');
   */
  headerIsnt(name: string, value: string): this {
    this.assert('notStrictEqual', [this.res.get(name), value], `not ${name}: ${value}`, this.headerIsnt);
    return this;
  }

  /**
   * Check response header for similar match.
   * @example
   * (await ua.getOk('/')).headerLike('Cache-Control', /max-age=\d+/);
   */
  headerLike(name: string, regex: RegExp): this {
    this.assert('match', [this.res.get(name), regex], `${name} is similar`, this.headerLike);
    return this;
  }

  /**
   * Check if JSON response contains a value that can be identified using the given JSON Pointer.
   * @example
   * (await ua.getOk('/user.json')).jsonHas('/name');
   *
   * // Check value in an array
   * (await ua.getOk('/users.json')).jsonHas('/0/name');
   */
  jsonHas(pointer: string): this {
    const has = jsonPointer(JSON.parse(this.body.toString()), pointer) !== undefined;
    this.assert('ok', [has], `has value for JSON Pointer "${pointer}" (JSON)`, this.jsonHas);
    return this;
  }

  /**
   * Check the value extracted from JSON response using the given JSON Pointer, which defaults to the root value if it
   * is omitted.
   * @example
   * (await ua.getOk('/user.json')).jsonIs({name: 'Bender'}).jsonIs('Bender', '/name');
   */
  jsonIs(value: JSONValue, pointer = ''): this {
    const expected = jsonPointer(JSON.parse(this.body.toString()), pointer);
    this.assert('deepStrictEqual', [expected, value], `exact match for JSON Pointer "${pointer}" (JSON)`, this.jsonIs);
    return this;
  }

  /**
   * Wait for next WebSocket message to arrive and return it.
   * @example
   * await ua.websocketOk('/echo');
   * await ua.sendOk('hello');
   * assert.equal(await ua.messageOk(), 'echo: hello');
   * await ua.closeOk(1000, '');
   */
  async messageOk(): Promise<JSONValue> {
    if (this._messages === undefined) throw new Error('No active WebSocket connection');
    const message = (await this._messages.next()).value[0];
    this.assert('ok', [true], 'message received', this.messageOk);
    return message;
  }

  /**
   * Create a new test user-agent, usually called with `app.newTestUserAgent()`. The exception format of the application
   * will be changed to `txt`.
   * @example
   * const ua = await TestUserAgent.newTestUserAgent(app, {maxRedirects: 5});
   */
  static async newTestUserAgent(
    app: App,
    options?: UserAgentOptions,
    serverOptions?: ServerOptions
  ): Promise<TestUserAgent> {
    app.exceptionFormat = 'txt';
    return await new TestUserAgent(options).start(app, serverOptions);
  }

  /**
   * Perform an `OPTIONS` request and check for transport errors.
   * @example
   * (await ua.optionsOk('/users')).statusIs(200).headerIs('Allow', 'GET, POST');
   */
  async optionsOk(url: string | URL, options?: UserAgentRequestOptions): Promise<this> {
    return await this._requestOk(this.optionsOk, 'OPTIONS', url, options);
  }

  /**
   * Perform a `PATCH` request and check for transport errors.
   * @example
   * (await ua.patchOk('/users/23', {json: {name: 'Leela'}})).statusIs(200);
   */
  async patchOk(url: string | URL, options?: UserAgentRequestOptions): Promise<this> {
    return await this._requestOk(this.patchOk, 'PATCH', url, options);
  }

  /**
   * Perform a `POST` request and check for transport errors.
   * @example
   * // Submit a form
   * (await ua.postOk('/login', {form: {user: 'kraih', pass: 's3cret'}})).statusIs(200);
   *
   * // Upload a file
   * const file = {content: 'Hello Mojo!', filename: 'test.txt'};
   * (await ua.postOk('/upload', {formData: {file}})).statusIs(200);
   */
  async postOk(url: string | URL, options?: UserAgentRequestOptions): Promise<this> {
    return await this._requestOk(this.postOk, 'POST', url, options);
  }

  /**
   * Perform a `POST` request and check for transport errors, but leave the response body for Server-Sent Events. Note
   * that this method is EXPERIMENTAL and might change without warning!
   * @example
   * await ua.postSSEOk('/chat', {json: {message: 'Hello'}});
   * (await ua.sseOk()).sseTypeIs('reply');
   */
  async postSSEOk(url: string | URL, options?: UserAgentRequestOptions): Promise<this> {
    return await this._sseOk(this.postSSEOk, 'POST', url, options);
  }

  /**
   * Perform a `PUT` request and check for transport errors.
   * @example
   * (await ua.putOk('/users/23', {json: {name: 'Bender'}})).statusIs(200);
   */
  async putOk(url: string | URL, options?: UserAgentRequestOptions): Promise<this> {
    return await this._requestOk(this.putOk, 'PUT', url, options);
  }

  /**
   * Perform a `QUERY` request and check for transport errors.
   * @example
   * (await ua.queryOk('/search', {form: {q: 'mojo'}})).statusIs(200);
   */
  async queryOk(url: string | URL, options?: UserAgentRequestOptions): Promise<this> {
    return await this._requestOk(this.queryOk, 'QUERY', url, options);
  }

  /**
   * Current HTTP response, or WebSocket handshake response.
   * @example
   * // Custom assertion
   * await ua.getOk('/');
   * assert.equal(ua.res.statusMessage, 'OK');
   */
  get res(): UserAgentResponse {
    const res = this._res;
    if (res === undefined) throw new Error('No active HTTP response');
    return res;
  }

  /**
   * Send WebSocket message.
   * @example
   * await ua.websocketOk('/echo');
   * await ua.sendOk('hello');
   *
   * // JSON message
   * await ua.websocketOk('/echo.json', {json: true});
   * await ua.sendOk({hello: 'world'});
   */
  async sendOk(message: any): Promise<void> {
    await this.ws.send(message);
    this.assert('ok', [true], 'send message', this.sendOk);
  }

  /**
   * Current Server-Sent Event. Note that this property is EXPERIMENTAL and might change without warning!
   * @example
   * await ua.getSSEOk('/events');
   * await ua.sseOk();
   * const {id, type, text} = ua.sse;
   */
  get sse(): SSEEvent {
    const sse = this._sse;
    if (sse === undefined) throw new Error('No Server-Sent Event received');
    return sse;
  }

  /**
   * Close Server-Sent Events connection. Note that this method is EXPERIMENTAL and might change without warning!
   * @example
   * await ua.getSSEOk('/events');
   * await ua.sseOk();
   * await ua.sseFinishOk();
   */
  async sseFinishOk(): Promise<this> {
    await this._sseIterator.return?.();
    this._sseEvents = undefined;
    this.assert('ok', [true], 'closed SSE connection', this.sseFinishOk);
    return this;
  }

  /**
   * Wait for Server-Sent Events connection to be closed by the server. Note that this method is EXPERIMENTAL and might
   * change without warning!
   * @example
   * await ua.getSSEOk('/events');
   * await ua.sseFinishedOk();
   */
  async sseFinishedOk(): Promise<this> {
    const events = this._sseIterator;
    while ((await events.next()).done !== true);
    this._sseEvents = undefined;
    this.assert('ok', [true], 'SSE connection has been closed', this.sseFinishedOk);
    return this;
  }

  /**
   * Check Server-Sent Event id for exact match. Note that this method is EXPERIMENTAL and might change without warning!
   * @example
   * (await ua.sseOk()).sseIdIs('23');
   */
  sseIdIs(id: string | null): this {
    this.assert('strictEqual', [this.sse.id, id], 'exact match for SSE event id', this.sseIdIs);
    return this;
  }

  /**
   * Opposite of `sseIdIs`. Note that this method is EXPERIMENTAL and might change without warning!
   * @example
   * (await ua.sseOk()).sseIdIsnt('24');
   */
  sseIdIsnt(id: string | null): this {
    this.assert('notStrictEqual', [this.sse.id, id], 'no match for SSE event id', this.sseIdIsnt);
    return this;
  }

  /**
   * Wait for next Server-Sent Event to arrive. Note that this method is EXPERIMENTAL and might change without warning!
   * @example
   * await ua.getSSEOk('/events');
   * (await ua.sseOk()).sseTypeIs('greeting').sseTextIs('Hello World!');
   * (await ua.sseOk()).sseTypeIs('farewell').sseTextIs('Goodbye World!');
   */
  async sseOk(): Promise<this> {
    const {done, value} = await this._sseIterator.next();
    if (done !== true) this._sse = value;
    this.assert('ok', [done !== true], 'event received', this.sseOk);
    return this;
  }

  /**
   * Check Server-Sent Event text for exact match. Note that this method is EXPERIMENTAL and might change without
   * warning!
   * @example
   * (await ua.sseOk()).sseTextIs('Hello World!');
   */
  sseTextIs(text: string): this {
    this.assert('strictEqual', [this.sse.text, text], 'exact match for SSE event text', this.sseTextIs);
    return this;
  }

  /**
   * Opposite of `sseTextIs`. Note that this method is EXPERIMENTAL and might change without warning!
   * @example
   * (await ua.sseOk()).sseTextIsnt('Bye World!');
   */
  sseTextIsnt(text: string): this {
    this.assert('notStrictEqual', [this.sse.text, text], 'no match for SSE event text', this.sseTextIsnt);
    return this;
  }

  /**
   * Check Server-Sent Event text for similar match. Note that this method is EXPERIMENTAL and might change without
   * warning!
   * @example
   * (await ua.sseOk()).sseTextLike(/Hello/);
   */
  sseTextLike(regex: RegExp): this {
    this.assert('match', [this.sse.text, regex], 'similar match for SSE event text', this.sseTextLike);
    return this;
  }

  /**
   * Opposite of `sseTextLike`. Note that this method is EXPERIMENTAL and might change without warning!
   * @example
   * (await ua.sseOk()).sseTextUnlike(/Bye/);
   */
  sseTextUnlike(regex: RegExp): this {
    this.assert('doesNotMatch', [this.sse.text, regex], 'no similar match for SSE event text', this.sseTextUnlike);
    return this;
  }

  /**
   * Check Server-Sent Event type for exact match. Note that this method is EXPERIMENTAL and might change without
   * warning!
   * @example
   * (await ua.sseOk()).sseTypeIs('greeting');
   */
  sseTypeIs(type: string): this {
    this.assert('strictEqual', [this.sse.type, type], 'exact match for SSE event type', this.sseTypeIs);
    return this;
  }

  /**
   * Opposite of `sseTypeIs`. Note that this method is EXPERIMENTAL and might change without warning!
   * @example
   * (await ua.sseOk()).sseTypeIsnt('farewell');
   */
  sseTypeIsnt(type: string): this {
    this.assert('notStrictEqual', [this.sse.type, type], 'no match for SSE event type', this.sseTypeIsnt);
    return this;
  }

  /**
   * Check response status for exact match.
   * @example
   * (await ua.getOk('/does-not-exist')).statusIs(404);
   */
  statusIs(status: number): this {
    this.assert('strictEqual', [this.res.statusCode, status], `response status is ${status}`, this.statusIs);
    return this;
  }

  /**
   * Check text content of the first HTML/XML element matching the CSS selector for similar match.
   * @example
   * (await ua.getOk('/')).textLike('head > title', /Welcome/);
   */
  textLike(selector: string, regex: RegExp): this {
    this.assert(
      'match',
      [this._html.at(selector)?.text() ?? '', regex],
      `similar match for selector "${selector}"`,
      this.textLike
    );
    return this;
  }

  /**
   * Opposite of `textLike`.
   * @example
   * (await ua.getOk('/')).textUnlike('head > title', /Bye/);
   */
  textUnlike(selector: string, regex: RegExp): this {
    this.assert(
      'doesNotMatch',
      [this._html.at(selector)?.text() ?? '', regex],
      `no similar match for selector "${selector}"`,
      this.textUnlike
    );
    return this;
  }

  /**
   * Check response `Content-Type` header for exact match.
   * @example
   * (await ua.getOk('/')).typeIs('text/html; charset=utf-8');
   */
  typeIs(value: string): this {
    this.assert('strictEqual', [this.res.type, value], `Content-Type: ${value}`, this.typeIs);
    return this;
  }

  /**
   * Check response `Content-Type` header for similar match.
   * @example
   * (await ua.getOk('/')).typeLike(/html/);
   */
  typeLike(regex: RegExp): this {
    this.assert('match', [this.res.type, regex], 'Content-Type is similar', this.typeLike);
    return this;
  }

  /**
   * Open a WebSocket connection and check for transport errors.
   * @example
   * await ua.websocketOk('/echo');
   * await ua.sendOk('hello');
   * assert.equal(await ua.messageOk(), 'echo: hello');
   * await ua.closeOk(1000, '');
   *
   * // Handshake with subprotocols
   * await ua.websocketOk('/ws', {protocols: ['test/1', 'test/2']});
   */
  async websocketOk(url: string | URL, options?: UserAgentWebSocketOptions): Promise<void> {
    const ws = (this._ws = await this.websocket(url, options));

    this._res = ws.handshake ?? undefined;
    this._finished = null;
    ws.on('close', (...args: [number, string]) => (this._finished = args));
    this._messages = on(this.ws, 'message');

    this.assert('ok', [true], `WebSocket handshake with ${url.toString()}`, this.websocketOk);
  }

  /**
   * Active WebSocket connection.
   * @example
   * // Send a ping frame
   * await ua.websocketOk('/echo');
   * await ua.ws.ping(Buffer.from('test'));
   */
  get ws(): WebSocket {
    const ws = this._ws;
    if (ws === undefined) throw new Error('No active WebSocket connection');
    return ws;
  }

  /**
   * Check if YAML response contains a value that can be identified using the given JSON Pointer.
   * @example
   * (await ua.getOk('/user.yaml')).yamlHas('/name');
   */
  yamlHas(pointer: string): this {
    const has = jsonPointer(parseYAML(this.body.toString()) as JSONValue, pointer) !== undefined;
    this.assert('ok', [has], `has value for JSON Pointer "${pointer}" (YAML)`, this.yamlHas);
    return this;
  }

  /**
   * Check the value extracted from YAML response using the given JSON Pointer, which defaults to the root value if it
   * is omitted.
   * @example
   * (await ua.getOk('/user.yaml')).yamlIs({name: 'Bender'}).yamlIs('Bender', '/name');
   */
  yamlIs(value: JSONValue, pointer = ''): this {
    const expected = jsonPointer(parseYAML(this.body.toString()) as JSONValue, pointer);
    this.assert('deepStrictEqual', [expected, value], `exact match for JSON Pointer "${pointer}" (YAML)`, this.yamlIs);
    return this;
  }

  get _html(): DOM {
    if (this._dom === undefined) this._dom = new DOM(this.body.toString());
    return this._dom;
  }

  async _requestOk(
    skip: SkipFunction,
    method: string,
    url: string | URL,
    options?: UserAgentRequestOptions
  ): Promise<this> {
    this._res = await this.request({method, url, ...options});
    this._dom = undefined;
    this.body = await this.res.buffer();
    this.assert('ok', [true], `${method.toUpperCase()} request for ${url.toString()}`, skip);
    return this;
  }

  get _sseIterator(): AsyncIterator<SSEEvent> {
    const events = this._sseEvents;
    if (events === undefined) throw new Error('No active SSE connection');
    return events;
  }

  async _sseOk(
    skip: SkipFunction,
    method: string,
    url: string | URL,
    options?: UserAgentRequestOptions
  ): Promise<this> {
    this._res = await this.request({method, url, ...options});
    this._dom = undefined;
    this._sse = undefined;
    this._sseEvents = this.res.sse();
    this.assert('ok', [true], `${method.toUpperCase()} request for ${url.toString()}`, skip);
    return this;
  }

  async _waitFinished(): Promise<void> {
    if (this._finished != null) return;
    return await new Promise(resolve => {
      this.ws.once('close', () => {
        resolve();
      });
    });
  }
}
