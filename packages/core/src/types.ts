import type {App} from './app.ts';
import type {Context} from './context.ts';
import type {Route} from './router/route.ts';
import type {CookieJar} from './user-agent/cookie-jar.ts';
import type {SafeString} from './util.ts';
import type {ValidatorResult} from './validator/result.ts';
import type {Validation} from './validator/validation.ts';
import type {Agent} from 'node:http';
import type {Readable, Stream} from 'node:stream';
import type {URL} from 'node:url';
import type {InspectOptions} from 'node:util';

export type {JSONValue} from '@mojojs/util';

/**
 * JSON schema for use with the validator.
 */
export interface JSONSchema {
  /**
   * Unique id, used to cache the compiled validation function and to look up the schema by name.
   */
  $id?: string;
  [key: string]: any;
}

/**
 * Application object, for use in plugins.
 * @example
 * // Plugin with types
 * export default function myPlugin(app: MojoApp, options: Record<string, any>): void {
 *   app.addHelper('greet', (ctx: MojoContext) => ctx.render({text: 'Hello Mojo!'}));
 * }
 */
export type MojoApp = App;
/**
 * Route object, for use in plugins.
 */
export type MojoRoute = Route;

/**
 * Context object with all default helpers, for use in actions, helpers and hooks.
 * @example
 * // Controller with types
 * export default class FooController {
 *   async hello(ctx: MojoContext): Promise<void> {
 *     await ctx.render({text: 'Hello Mojo!'});
 *   }
 * }
 *
 * // Add types for your own helpers
 * declare module '@mojojs/core' {
 *   interface MojoContext {
 *     greet: (name: string) => Promise<boolean>;
 *   }
 * }
 */
export interface MojoContext extends Context {
  /**
   * Tag helpers, also available as `tags` in templates.
   * @example
   * // "<img src="/static/logo.png">"
   * await ctx.tags.image('logo.png');
   */
  tags: MojoTags;
  /**
   * Get CSRF token for the current session, a new one is generated if necessary. The token is masked with a random value,
   * so it is different every time, but all of them stay valid for the whole session.
   * @example
   * // Send token with "X-CSRF-Token" header
   * const headers = {'X-CSRF-Token': await ctx.csrfToken()};
   */
  csrfToken: () => Promise<string>;
  /**
   * Get the name of the current route, or `null` if there is none.
   * @example
   * // Highlight link for current page
   * const isActive = ctx.currentRoute() === 'index';
   */
  currentRoute: () => string | null;
  /**
   * Render an exception response in the appropriate format by delegating to more specific exception helpers for HTTP
   * and WebSockets.
   * @example
   * // Handle exceptions from a callback
   * stream.on('error', error => ctx.exception(error));
   */
  exception: (error: Error) => Promise<boolean>;
  /**
   * Render the view `exception.${mode}` or `exception`, and set the response status to `500` (or the status of a
   * `util.HTTPError` exception). Defaults to a built-in page if no view could be found.
   * @example
   * await ctx.htmlException(new Error('Something went wrong!'));
   */
  htmlException: (error: Error) => Promise<boolean>;
  /**
   * Render the view `not-found.${mode}` or `not-found`, and set the response status to `404`. Defaults to a built-in
   * page if no view could be found.
   * @example
   * await ctx.htmlNotFound();
   */
  htmlNotFound: () => Promise<boolean>;
  /**
   * Log the exception and render an HTTP exception response in the appropriate format, by delegating to more specific
   * exception helpers for HTML, JSON and plain text rendering. The response status is `500`, or the status of a
   * `util.HTTPError` exception.
   * @example
   * // Response with "403" status
   * await ctx.httpException(new util.HTTPError(403));
   */
  httpException: (error: any) => Promise<boolean>;
  /**
   * Render a view and get the result as a `SafeString` object, or `null` if nothing could be rendered. Very useful to
   * include partial views in templates.
   * @example
   * // Include view "users/_details.*.*" and pass it a stash value
   * const html = await ctx.include({view: 'users/_details'}, {user: 'kraih'});
   */
  include: (options: MojoRenderOptions, stash: Record<string, any>) => Promise<SafeString | null>;
  /**
   * Serialize data structure for debugging.
   * @example
   * // "{ hello: 'world' }"
   * ctx.inspect({hello: 'world'}, {});
   */
  inspect: (object: Record<string, any>, options: InspectOptions) => string;
  /**
   * Render a JSON response and set the response status to `500` (or the status of a `util.HTTPError` exception).
   * Details about the exception are only included in `development` mode.
   * @example
   * await ctx.jsonException(new Error('Something went wrong!'));
   */
  jsonException: (error: Error) => Promise<boolean>;
  /**
   * Render a JSON response and set the response status to `404`.
   * @example
   * await ctx.jsonNotFound();
   */
  jsonNotFound: () => Promise<boolean>;
  /**
   * Render a not found response in the appropriate format, by delegating to more specific helpers for HTML, JSON and
   * plain text rendering.
   * @example
   * // Resource does not exist
   * const user = await ctx.models.users.find(23);
   * if (user === null) return ctx.notFound();
   */
  notFound: () => Promise<boolean>;
  /**
   * Perform `GET` request and forward the response as efficiently as possible.
   * @example
   * await ctx.proxyGet('http://mojolicious.org', {headers: {Accept: 'application/json'}});
   */
  proxyGet: (url: string | URL, config: UserAgentRequestOptions) => Promise<void>;
  /**
   * Perform `POST` request and forward the response as efficiently as possible.
   * @example
   * await ctx.proxyPost('http://mojolicious.org', {json: {hello: 'world'}});
   */
  proxyPost: (url: string | URL, config: UserAgentRequestOptions) => Promise<void>;
  /**
   * Perform a custom HTTP request and forward the response as efficiently as possible. The cookie jar of `ctx.ua` is
   * not used for proxied requests, because it would be shared by all users.
   * @example
   * // Forward with exception handling
   * ctx.proxyRequest({method: 'GET', url: 'http://mojolicious.org'}).catch(async error => {
   *   ctx.log.debug(`Proxy error: ${error}`);
   *   await ctx.render({text: 'Something went wrong!', status: 400});
   * });
   *
   * // Forward with custom request and response headers
   * const headers = ctx.req.headers.clone().dehop().set('X-Proxy', 'Mojo').toObject();
   * await ctx.proxyRequest({method: 'GET', url: 'http://example.com', headers});
   * ctx.res.set('X-Proxy', 'Mojo');
   */
  proxyRequest: (config: UserAgentRequestOptions) => Promise<void>;
  /**
   * Generate HTML tag, attribute values and content will be escaped automatically.
   * @example
   * // "<div></div>"
   * await ctx.tag('div');
   *
   * // "<div class="wrapper">Hello World!</div>"
   * await ctx.tag('div', {class: 'wrapper'}, 'Hello World!');
   *
   * // "<div data-id="23">Hello World!</div>"
   * await ctx.tag('div', {data: {id: '23'}}, async () => 'Hello World!');
   */
  tag: (name: string, attrs?: TagAttrs, content?: TagContent) => Promise<SafeString>;
  /**
   * Render a plain text response and set the response status to `500` (or the status of a `util.HTTPError` exception).
   * The stack trace is only included in `development` mode.
   * @example
   * await ctx.txtException(new Error('Something went wrong!'));
   */
  txtException: (error: Error) => Promise<boolean>;
  /**
   * Render a plain text response and set the response status to `404`.
   * @example
   * await ctx.txtNotFound();
   */
  txtNotFound: () => Promise<boolean>;
  /**
   * Log the exception and close the WebSocket connection with status `1011`.
   * @example
   * await ctx.websocketException(new Error('Something went wrong!'));
   */
  websocketException: (error: any) => Promise<boolean>;
  [key: string]: any;
}

/**
 * Function used for actions and helpers, the context is always the first argument.
 * @example
 * // Reusable action
 * const hello: MojoAction = async ctx => ctx.render({text: 'Hello Mojo!'});
 * app.get('/hello', hello);
 */
export type MojoAction = (ctx: MojoContext, ...args: any[]) => any;

// Middleware from different frameworks extends the request and response objects in incompatible ways
/**
 * Connect/Express style middleware.
 * @example
 * // Custom middleware
 * const poweredBy: MojoMiddleware = (req, res, next) => {
 *   res.setHeader('X-Powered-By', 'mojo.js');
 *   next();
 * };
 * app.middleware(poweredBy);
 */
export type MojoMiddleware = (req: any, res: any, next: (error?: any) => void) => any;

/**
 * Storage for user defined models, can be extended to add types for your own models.
 * @example
 * // Add types for your own models
 * declare module '@mojojs/core' {
 *   interface MojoModels {
 *     users: Users;
 *   }
 * }
 */
export interface MojoModels {
  [key: string]: any;
}

/**
 * Tag helpers, available as `ctx.tags` and as `tags` in templates. Form fields automatically pick up previous input
 * values and show them as default. Fields that failed validation, and their labels, get the class `field-with-error`.
 */
export interface MojoTags {
  /**
   * Generate `<script>`, `<link>` or `<img>` tag for static asset, depending on the file extension.
   * @example
   * // "<script src="/static/assets/app.js"></script>"
   * await ctx.tags.asset('app.js');
   *
   * // "<script src="/static/assets/app.js" async="async"></script>"
   * await ctx.tags.asset('app.js', {async: 'async'});
   */
  asset: (path: string, attrs?: TagAttrs) => Promise<SafeString>;
  /**
   * Generate `<form>` tag with a single submit button, for the given route or path.
   * @example
   * // "<form action="/logout"><input value="Log out" type="submit"></form>"
   * await ctx.tags.buttonTo('/logout', {}, 'Log out');
   *
   * // Route with placeholder values
   * await ctx.tags.buttonTo(['remove_user', {values: {id: '23'}}], {class: 'danger'}, 'Remove');
   */
  buttonTo: (target: URLTarget, attrs: TagAttrs, text: string) => Promise<SafeString>;
  /**
   * Generate `<input>` tag of type `checkbox`.
   * @example
   * // "<input value="yes" type="checkbox" name="subscribe">"
   * await ctx.tags.checkBox('subscribe', {value: 'yes'});
   */
  checkBox: (name: string, attrs?: TagAttrs) => Promise<SafeString>;
  /**
   * Generate `<input>` tag of type `color`.
   * @example
   * // "<input value="#ffffff" type="color" name="background">"
   * await ctx.tags.colorField('background', {value: '#ffffff'});
   */
  colorField: (name: string, attrs?: TagAttrs) => Promise<SafeString>;
  /**
   * Generate `<input>` tag of type `hidden` with the CSRF token for the current session.
   * @example
   * // "<input type="hidden" name="csrf_token" value="fa6a08...">"
   * await ctx.tags.csrfField();
   */
  csrfField: () => Promise<SafeString>;
  /**
   * Generate `<input>` tag of type `date`.
   * @example
   * // "<input value="2012-12-21" type="date" name="end">"
   * await ctx.tags.dateField('end', {value: '2012-12-21'});
   */
  dateField: (name: string, attrs?: TagAttrs) => Promise<SafeString>;
  /**
   * Generate `<input>` tag of type `datetime`.
   * @example
   * // "<input value="2012-12-21T23:59:59Z" type="datetime" name="end">"
   * await ctx.tags.datetimeField('end', {value: '2012-12-21T23:59:59Z'});
   */
  datetimeField: (name: string, attrs?: TagAttrs) => Promise<SafeString>;
  /**
   * Generate `<input>` tag of type `email`.
   * @example
   * // "<input value="nospam@example.com" type="email" name="notify">"
   * await ctx.tags.emailField('notify', {value: 'nospam@example.com'});
   */
  emailField: (name: string, attrs?: TagAttrs) => Promise<SafeString>;
  /**
   * Generate `<link>` tag for favicon, defaults to the one that comes bundled with the framework.
   * @example
   * // "<link rel="icon" href="/static/favicon.ico">"
   * await ctx.tags.favicon('favicon.ico');
   */
  favicon: (file?: string) => Promise<SafeString>;
  /**
   * Generate `<input>` tag of type `file`.
   * @example
   * // "<input type="file" name="avatar">"
   * await ctx.tags.fileField('avatar');
   */
  fileField: (name: string, attrs?: TagAttrs) => Promise<SafeString>;
  /**
   * Generate `<form>` tag for the given route or path. For routes that do not allow `GET`, the `method` attribute will
   * be added automatically, with a `_method` query parameter for all methods other than `POST`.
   * @example
   * // "<form action="/search"><input type="text" name="q"></form>"
   * await ctx.tags.formFor('/search', {}, ctx.tags.textField('q'));
   *
   * // Route with placeholder values
   * await ctx.tags.formFor(['update_user', {values: {id: '23'}}], {class: 'user'}, async () => {
   *   return ctx.tags.submitButton('Save');
   * });
   */
  formFor: (target: URLTarget, attrs: TagAttrs, content: TagContent) => Promise<SafeString>;
  /**
   * Generate `<input>` tag of type `hidden`.
   * @example
   * // "<input type="hidden" name="foo" value="bar">"
   * await ctx.tags.hiddenField('foo', 'bar');
   */
  hiddenField: (name: string, value: string, attrs?: TagAttrs) => Promise<SafeString>;
  /**
   * Generate `<img>` tag for static file.
   * @example
   * // "<img src="/static/myapp/logo.png" alt="Logo">"
   * await ctx.tags.image('myapp/logo.png', {alt: 'Logo'});
   */
  image: (target: string, attrs?: TagAttrs) => Promise<SafeString>;
  /**
   * Generate `<input>` tag.
   * @example
   * // "<input name="first_name">"
   * await ctx.tags.input('first_name');
   *
   * // "<input type="checkbox" name="employed">"
   * await ctx.tags.input('employed', {type: 'checkbox'});
   */
  input: (name: string, attrs?: TagAttrs) => Promise<SafeString>;
  /**
   * Generate `<label>` tag for the form field with the given id.
   * @example
   * // "<label class="user" for="first_name">First name</label>"
   * await ctx.tags.labelFor('first_name', 'First name', {class: 'user'});
   */
  labelFor: (name: string, value: TagContent, attrs?: TagAttrs) => Promise<SafeString>;
  /**
   * Generate `<a>` tag for the given route or path.
   * @example
   * // "<a href="/about">About us</a>"
   * await ctx.tags.linkTo('/about', {}, 'About us');
   *
   * // Route with placeholder values
   * await ctx.tags.linkTo(['show_user', {values: {id: '23'}}], {class: 'user'}, 'Profile');
   */
  linkTo: (target: URLTarget, attrs: TagAttrs, content: TagContent) => Promise<SafeString>;
  /**
   * Generate `<input>` tag of type `month`.
   * @example
   * // "<input value="2012-12" type="month" name="vacation">"
   * await ctx.tags.monthField('vacation', {value: '2012-12'});
   */
  monthField: (name: string, attrs?: TagAttrs) => Promise<SafeString>;
  /**
   * Generate `<input>` tag of type `number`.
   * @example
   * // "<input min="0" max="200" type="number" name="age">"
   * await ctx.tags.numberField('age', {min: '0', max: '200'});
   */
  numberField: (name: string, attrs?: TagAttrs) => Promise<SafeString>;
  /**
   * Generate `<input>` tag of type `password`, previous input values are never shown.
   * @example
   * // "<input type="password" name="pass">"
   * await ctx.tags.passwordField('pass');
   */
  passwordField: (name: string, attrs?: TagAttrs) => Promise<SafeString>;
  /**
   * Generate `<input>` tag of type `radio`.
   * @example
   * // "<input value="germany" type="radio" name="country">"
   * await ctx.tags.radioButton('country', {value: 'germany'});
   */
  radioButton: (name: string, attrs?: TagAttrs) => Promise<SafeString>;
  /**
   * Generate `<input>` tag of type `range`.
   * @example
   * // "<input min="0" max="200" type="range" name="age">"
   * await ctx.tags.rangeField('age', {min: '0', max: '200'});
   */
  rangeField: (name: string, attrs?: TagAttrs) => Promise<SafeString>;
  /**
   * Generate `<script>` tag for static file.
   * @example
   * // "<script src="/static/app.js" async="async"></script>"
   * await ctx.tags.script('app.js', {async: 'async'});
   */
  script: (target: string, attrs?: TagAttrs) => Promise<SafeString>;
  /**
   * Generate `<input>` tag of type `search`.
   * @example
   * // "<input type="search" name="q">"
   * await ctx.tags.searchField('q');
   */
  searchField: (name: string, attrs?: TagAttrs) => Promise<SafeString>;
  /**
   * Generate `<link>` tag of type `stylesheet` for static file.
   * @example
   * // "<link rel="stylesheet" href="/static/app.css" media="print">"
   * await ctx.tags.style('app.css', {media: 'print'});
   */
  style: (target: string, attrs?: TagAttrs) => Promise<SafeString>;
  /**
   * Generate `<input>` tag of type `submit`, the text defaults to `Ok`.
   * @example
   * // "<input value="Ok" type="submit">"
   * await ctx.tags.submitButton();
   *
   * // "<input value="Search" class="foo" type="submit">"
   * await ctx.tags.submitButton('Search', {class: 'foo'});
   */
  submitButton: (text?: string, attrs?: TagAttrs) => Promise<SafeString>;
  /**
   * Generate `<input>` tag of type `tel`.
   * @example
   * // "<input value="123456789" type="tel" name="work">"
   * await ctx.tags.telField('work', {value: '123456789'});
   */
  telField: (name: string, attrs?: TagAttrs) => Promise<SafeString>;
  /**
   * Generate `<textarea>` tag.
   * @example
   * // "<textarea name="story"></textarea>"
   * await ctx.tags.textArea('story');
   *
   * // "<textarea cols="40" name="story">Default!</textarea>"
   * await ctx.tags.textArea('story', {cols: '40'}, 'Default!');
   */
  textArea: (name: string, attrs?: TagAttrs, content?: TagContent) => Promise<SafeString>;
  /**
   * Generate `<input>` tag of type `text`.
   * @example
   * // "<input class="user" type="text" name="first_name">"
   * await ctx.tags.textField('first_name', {class: 'user'});
   */
  textField: (name: string, attrs?: TagAttrs) => Promise<SafeString>;
  /**
   * Generate `<input>` tag of type `time`.
   * @example
   * // "<input value="23:59" type="time" name="meeting">"
   * await ctx.tags.timeField('meeting', {value: '23:59'});
   */
  timeField: (name: string, attrs?: TagAttrs) => Promise<SafeString>;
  /**
   * Generate `<input>` tag of type `url`.
   * @example
   * // "<input value="https://mojolicious.org" type="url" name="address">"
   * await ctx.tags.urlField('address', {value: 'https://mojolicious.org'});
   */
  urlField: (name: string, attrs?: TagAttrs) => Promise<SafeString>;
  /**
   * Generate `<input>` tag of type `week`.
   * @example
   * // "<input value="2012-W16" type="week" name="vacation">"
   * await ctx.tags.weekField('vacation', {value: '2012-W16'});
   */
  weekField: (name: string, attrs?: TagAttrs) => Promise<SafeString>;
  [key: string]: any;
}

/**
 * Arguments for routes that can match any HTTP request method: patterns, lists of methods, restrictive placeholders and
 * actions, in any order.
 */
export type AnyArguments = (string | string[] | MojoAction | Record<string, string[] | RegExp>)[];
/**
 * Arguments for routes with a specific HTTP request method: patterns, restrictive placeholders and actions, in any
 * order.
 */
export type RouteArguments = (string | MojoAction | Record<string, string[] | RegExp>)[];
/**
 * Values allowed for a placeholder, as a regular expression, a single value, or a list of values.
 */
export type PlaceholderType = RegExp | string | string[];

/**
 * Attributes for HTML tags. Attributes with the value `true` are rendered without a value, those with the value `false`
 * are left out, and an object for `data` is turned into `data-*` attributes.
 */
export type TagAttrs = Record<string, string | number | boolean | SafeString | Record<string, string>>;
/**
 * Content for HTML tags, everything but `SafeString` objects will be escaped.
 */
export type TagContent = string | SafeString | Promise<string | SafeString> | (() => Promise<string | SafeString>);

/**
 * Collection of helpers that share a prefix.
 */
export type NestedHelpers = Record<string, () => MojoAction>;
/**
 * Collection of helpers that share a prefix, bound to a context.
 */
export type ScopedNestedHelpers = NestedHelpers & {_ctx: MojoContext};

/**
 * Information about the backend that received the request.
 */
export interface BackendInfo {
  /**
   * Name of the backend, usually `server`, `cgi` or `mock`.
   */
  name: string;
  [key: string]: any;
}

/**
 * Session data, values have to be serializable as JSON.
 */
export interface SessionData {
  /**
   * CSRF token, usually accessed with `ctx.csrfToken()`.
   */
  csrfToken?: string;
  /**
   * Time for the session to expire in seconds from now, persists between requests. The value `0` allows the session to
   * persist until the browser window is closed.
   */
  expiration?: number;
  /**
   * Absolute time for the session to expire in seconds since the epoch, only valid for one request.
   */
  expires?: number;
  /**
   * Data stored for the current request by the previous one, usually accessed with `ctx.flash()`.
   */
  flash?: Record<string, any>;
  /**
   * Data to be stored for the next request, usually changed with `ctx.flash()`.
   */
  nextFlash?: Record<string, any>;
  [key: string]: any;
}

/**
 * Options for new applications.
 */
export interface AppOptions {
  /**
   * Initial application config.
   */
  config?: Record<string, any>;
  /**
   * Format for HTTP exceptions (`html`, `json` or `txt`), defaults to `html`.
   */
  exceptionFormat?: string;
  /**
   * Disable the command line interface if the application has been imported, defaults to `true`.
   */
  detectImport?: boolean;
  /**
   * Operating mode, defaults to the value of the `NODE_ENV` environment variable or `development`.
   */
  mode?: string;
  /**
   * Rotating secret passphrases used for encrypted cookies and the like. The first one is used for new values, all
   * others only for existing ones.
   */
  secrets?: string[];
}

/**
 * Options for config plugins.
 */
export interface ConfigOptions {
  /**
   * File extension for config files, defaults to `json` or `yml`, depending on the plugin.
   */
  ext?: string;
  /**
   * Path to config file, relative to the application home directory, defaults to `config` with the file extension from
   * `ext`.
   */
  file?: string;
}

/**
 * Options for cookies.
 */
export interface CookieOptions {
  /**
   * Domain for which the cookie is valid.
   */
  domain?: string;
  /**
   * Expiration date.
   */
  expires?: Date;
  /**
   * Prevent JavaScript from accessing the cookie.
   */
  httpOnly?: boolean;
  /**
   * Time for the cookie to expire in seconds from now.
   */
  maxAge?: number;
  /**
   * Partition the cookie by top-level site, to be used in accordance with the CHIPS amendment to RFC 6265.
   */
  partitioned?: boolean;
  /**
   * Path for which the cookie is valid.
   */
  path?: string;
  /**
   * Control if the cookie is sent with cross-site requests.
   */
  sameSite?: 'lax' | 'strict' | 'none';
  /**
   * Send the cookie only over HTTPS connections.
   */
  secure?: boolean;
}

/**
 * Options for URL generation.
 */
export interface MojoURLOptions {
  /**
   * Generate an absolute URL.
   */
  absolute?: boolean;
  /**
   * Fragment to append to the URL.
   */
  fragment?: string;
  /**
   * Query parameters to append to the URL.
   */
  query?: Record<string, string | string[]>;
  /**
   * Values for the placeholders of the route.
   */
  values?: Record<string, string>;
}

/**
 * Options for rendering, all other values are passed through to the template engine.
 */
export interface MojoRenderOptions {
  /**
   * Name of the template engine, usually detected automatically.
   */
  engine?: string;
  /**
   * Format of the response, like `html` or `json`, also used to select a view and the `Content-Type` header.
   */
  format?: string;
  /**
   * Inline template to render.
   */
  inline?: string;
  /**
   * Inline template to use as layout for an inline template.
   */
  inlineLayout?: string;
  /**
   * Data structure to render as JSON.
   */
  json?: any;
  /**
   * Name of the layout to use, from the `layouts` directory.
   */
  layout?: string;
  /**
   * Return `false` instead of throwing an exception if nothing could be rendered.
   */
  maybe?: boolean;
  /**
   * Format JSON to be more readable.
   */
  pretty?: boolean;
  /**
   * Response status code.
   */
  status?: number;
  /**
   * Text to render.
   */
  text?: string;
  /**
   * Variant of the view to use, like `phone` for `foo.html+phone.tmpl`.
   */
  variant?: string;
  /**
   * Name of the view to render, defaults to one based on the current controller and action.
   */
  view?: string;
  /**
   * Data structure to render as YAML.
   */
  yaml?: any;
  [key: string]: any;
}

/**
 * Options for the HTTP and WebSocket server.
 */
export interface ServerOptions {
  /**
   * Start multiple worker processes, defaults to `false`.
   */
  cluster?: boolean;
  /**
   * Time in milliseconds the parser will wait to receive the complete HTTP headers.
   */
  headersTimeout?: number;
  /**
   * Time in milliseconds a keep-alive connection is allowed to be inactive.
   */
  keepAliveTimeout?: number;
  /**
   * Locations to listen on, defaults to `http://*:3000`.
   */
  listen?: string[];
  /**
   * Maximum number of requests per keep-alive connection.
   */
  maxRequestsPerSocket?: number;
  /**
   * Maximum WebSocket message size in bytes, defaults to `262144` (256 KiB).
   */
  maxWebSocketSize?: number;
  /**
   * Do not print the server URLs to `STDOUT`, defaults to `false`.
   */
  quiet?: boolean;
  /**
   * Time in milliseconds for receiving the entire request from the client.
   */
  requestTimeout?: number;
  /**
   * Trust the `X-Forwarded-For` and `X-Forwarded-Proto` headers of a reverse proxy, defaults to `false`.
   */
  reverseProxy?: boolean;
  /**
   * Number of worker processes to start in cluster mode, defaults to the number of CPU cores.
   */
  workers?: number;
}

/**
 * Options for server requests, used by servers.
 */
export interface ServerRequestOptions {
  /**
   * Request body.
   */
  body: Readable;
  /**
   * Request headers as a list of alternating names and values.
   */
  headers: string[];
  /**
   * Connection is encrypted with TLS.
   */
  isSecure: boolean;
  /**
   * Request is a WebSocket handshake.
   */
  isWebSocket: boolean;
  /**
   * Request method.
   */
  method?: string;
  /**
   * Peer address.
   */
  remoteAddress?: string;
  /**
   * Reverse proxy support is activated.
   */
  reverseProxy: boolean;
  /**
   * Request target, usually the path with query string.
   */
  url?: string;
}

/**
 * Server-Sent Event.
 */
export interface SSEEvent {
  /**
   * Comment to send, all other values are ignored if there is one.
   */
  comment?: string;
  /**
   * Event id.
   */
  id?: string | number | null;
  /**
   * Event text, can have multiple lines.
   */
  text?: string;
  /**
   * Event type, defaults to `message`.
   */
  type?: string;
}

/**
 * Response body, used by servers.
 */
export type ServerResponseBody = string | Buffer | Stream | undefined;

/**
 * File uploaded with a `multipart/form-data` request.
 */
export interface FileUpload {
  /**
   * Transfer encoding of the file, like `7bit`.
   */
  encoding: string;
  /**
   * Name of the form field.
   */
  fieldname: string;
  /**
   * File content as a readable stream, `truncated` is `true` if the file was larger than the `fileSize` limit, and
   * should be checked after the stream has ended.
   */
  file: Readable & {truncated: boolean};
  /**
   * Name of the file.
   */
  filename: string;
  /**
   * MIME type of the file.
   */
  mimetype: string;
}

/**
 * Options for form parameters and file uploads.
 */
export interface UploadOptions {
  /**
   * Limits for form parameters and file uploads.
   */
  limits?: {
    /**
     * Maximum size of parameter names in bytes, defaults to `100`.
     */
    fieldNameSize?: number;
    /**
     * Maximum size of parameter values in bytes, defaults to `1048576` (1 MiB).
     */
    fieldSize?: number;
    /**
     * Maximum number of parameters that are not files, defaults to the value of `parts`.
     */
    fields?: number;
    /**
     * Maximum size of files in bytes, unlimited by default.
     */
    fileSize?: number;
    /**
     * Maximum number of files, unlimited by default.
     */
    files?: number;
    /**
     * Maximum number of parameters and files, defaults to `1000`.
     */
    parts?: number;
    /**
     * Maximum number of headers for every part of a multipart request, defaults to `2000`.
     */
    headerPairs?: number;
  };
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
   * Cookie jar to use, or `null` to disable cookies, defaults to a new cookie jar.
   */
  cookieJar?: CookieJar | null;
  /**
   * Maximum number of redirects to follow, defaults to `0`.
   */
  maxRedirects?: number;
  /**
   * Name of user-agent to send with `User-Agent` header.
   */
  name?: string;
}
interface SharedUserAgentRequestOptions {
  /**
   * Basic authentication credentials, like `user:password`.
   */
  auth?: string;
  /**
   * Headers to include in request.
   */
  headers?: Record<string, string>;
  /**
   * Key/value pairs to be sent with the query string.
   */
  query?: Record<string, string>;
  /**
   * Path to UNIX domain socket.
   */
  socketPath?: string;
  /**
   * URL of request target, can be relative to the `baseURL` of the user-agent.
   */
  url?: string | URL;
  /**
   * Use the cookie jar for this request, defaults to `true`. Note that this option is EXPERIMENTAL and might change
   * without warning!
   */
  withJar?: boolean;
}
/**
 * Options for HTTP requests.
 */
export interface UserAgentRequestOptions extends SharedUserAgentRequestOptions {
  /**
   * Alternative `http.Agent` object to use, for keep-alive or proxy support.
   */
  agent?: Agent;
  /**
   * Override the trusted CA certificates, defaults to the ones that ship with Node.js.
   */
  ca?: string | string[] | Buffer | Buffer[];
  /**
   * Request body.
   */
  body?: string | Uint8Array | NodeJS.ReadableStream;
  /**
   * Key/value pairs to be sent in `application/x-www-form-urlencoded` format.
   */
  form?: Record<string, string>;
  /**
   * Key/value pairs and file uploads, or a `FormData` object, to be sent in `multipart/form-data` format. File uploads
   * are objects with `content`, `filename` and optional `type` values.
   */
  formData?: Record<string, any> | FormData;
  /**
   * Disable TLS certificate validation.
   */
  insecure?: boolean;
  /**
   * Data structure to be sent in JSON format.
   */
  json?: any;
  /**
   * HTTP method for request.
   */
  method?: string;
  /**
   * Server name for the SNI (Server Name Indication) TLS extension.
   */
  servername?: string;
  /**
   * Signal to abort the request.
   */
  signal?: AbortSignal;
  /**
   * Data structure to be sent in YAML format.
   */
  yaml?: any;
}
/**
 * Options for WebSocket connections.
 */
export interface UserAgentWebSocketOptions extends SharedUserAgentRequestOptions {
  /**
   * Enable JSON mode, to encode and decode all messages automatically.
   */
  json?: boolean;
  /**
   * WebSocket subprotocols.
   */
  protocols?: string[];
}

/**
 * Route name or path, with optional options for URL generation.
 */
export type URLTarget = string | [string, MojoURLOptions];

/**
 * Error from JSON schema validation.
 */
export interface ValidationError {
  /**
   * JSON Pointer to the invalid value.
   */
  instancePath: string;
  /**
   * Error message.
   */
  message?: string;
  /**
   * JSON Pointer to the part of the schema that did not match.
   */
  schemaPath: string;
}

/**
 * Check for form validation, returns `true` if the value is valid.
 * @example
 * const palindrome: ValidatorCheck = (v, name, value) => value === [...value].reverse().join('');
 * app.validator.addCheck('palindrome', palindrome);
 */
export type ValidatorCheck = (validation: Validation, name: string, value: string, ...args: any[]) => boolean;

/**
 * Filter for form validation, returns a new value, an array of values, or `null` to remove the value.
 * @example
 * const lowercase: ValidatorFilter = value => value.toLowerCase();
 * app.validator.addFilter('lowercase', lowercase);
 */
export type ValidatorFilter = (value: string) => string | string[] | null;

/**
 * Validation function for a JSON schema, invalid values are reported with the result and not as an exception.
 * @example
 * // Check user input
 * const validate = ctx.schema({type: 'object', properties: {id: {type: 'number'}}});
 * const {isValid, errors} = validate(await ctx.req.json());
 */
export type ValidatorFunction = (data: any) => ValidatorResult;

interface WebSocketBackendEvents {
  close: () => void;
  error: (this: WebSocketBackend, error: Error) => void;
  message: (this: WebSocketBackend, message: Buffer, isBinary: boolean) => void;
  ping: () => void;
  pong: () => void;
}

/**
 * WebSocket implementation used for connections, usually from the `ws` package.
 */
export interface WebSocketBackend {
  /**
   * Close connection.
   */
  close: (code?: number, reason?: string | Buffer) => void;
  /**
   * Add an event listener.
   */
  on: <T extends keyof WebSocketBackendEvents>(event: T, listener: WebSocketBackendEvents[T]) => this;
  /**
   * Stop reading from the connection.
   */
  pause: () => void;
  /**
   * Send ping frame.
   */
  ping: (data?: any, mask?: boolean, cb?: (err: Error) => void) => void;
  /**
   * Continue reading from the connection.
   */
  resume: () => void;
  /**
   * Send message.
   */
  send: (data: any, cb?: (err?: Error) => void) => void;
}
