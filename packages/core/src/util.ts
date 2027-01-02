import type {Mode} from 'node:fs';
import {setTimeout} from 'node:timers/promises';
import {styleText} from 'node:util';
import Path from '@mojojs/path';
import Template from '@mojojs/template';
export * from '@mojojs/util';

interface FixOptions {
  author?: string;
  dependencies?: Record<string, string>;
  description?: string;
  devDependencies?: Record<string, string>;
  exports?: string;
  files?: string[];
  license?: string;
  name?: string;
  scripts?: Record<string, string>;
  version?: string;
}

// Maximum size of files to show source code from
const MAX_SOURCE_SIZE = 1048576;

// Unmarked codes are from RFC 7231
/**
 * Standard messages for all HTTP status codes.
 * @example
 * // "Not Found"
 * util.httpStatusMessages[404];
 */
export const httpStatusMessages: Record<number, string> = {
  100: 'Continue',
  101: 'Switching Protocols',
  102: 'Processing', // RFC 2518 (WebDAV)
  103: 'Early Hints', // RFC 8297
  200: 'OK',
  201: 'Created',
  202: 'Accepted',
  203: 'Non-Authoritative Information',
  204: 'No Content',
  205: 'Reset Content',
  206: 'Partial Content',
  207: 'Multi-Status', // RFC 2518 (WebDAV)
  208: 'Already Reported', // RFC 5842
  226: 'IM Used', // RFC 3229
  300: 'Multiple Choices',
  301: 'Moved Permanently',
  302: 'Found',
  303: 'See Other',
  304: 'Not Modified',
  305: 'Use Proxy',
  307: 'Temporary Redirect',
  308: 'Permanent Redirect', // RFC 7538
  400: 'Bad Request',
  401: 'Unauthorized',
  402: 'Payment Required',
  403: 'Forbidden',
  404: 'Not Found',
  405: 'Method Not Allowed',
  406: 'Not Acceptable',
  407: 'Proxy Authentication Required',
  408: 'Request Timeout',
  409: 'Conflict',
  410: 'Gone',
  411: 'Length Required',
  412: 'Precondition Failed',
  413: 'Request Entity Too Large',
  414: 'Request-URI Too Long',
  415: 'Unsupported Media Type',
  416: 'Request Range Not Satisfiable',
  417: 'Expectation Failed',
  418: "I'm a teapot", // RFC 2324 :)
  421: 'Misdirected Request', // RFC 7540
  422: 'Unprocessable Entity', // RFC 2518 (WebDAV)
  423: 'Locked', // RFC 2518 (WebDAV)
  424: 'Failed Dependency', // RFC 2518 (WebDAV)
  425: 'Too Early', // RFC 8470
  426: 'Upgrade Required', // RFC 2817
  428: 'Precondition Required', // RFC 6585
  429: 'Too Many Requests', // RFC 6585
  431: 'Request Header Fields Too Large', // RFC 6585
  451: 'Unavailable For Legal Reasons', // RFC 7725
  500: 'Internal Server Error',
  501: 'Not Implemented',
  502: 'Bad Gateway',
  503: 'Service Unavailable',
  504: 'Gateway Timeout',
  505: 'HTTP Version Not Supported',
  506: 'Variant Also Negotiates', // RFC 2295
  507: 'Insufficient Storage', // RFC 2518 (WebDAV)
  508: 'Loop Detected', // RFC 5842
  509: 'Bandwidth Limit Exceeded', // Unofficial
  510: 'Not Extended', // RFC 2774
  511: 'Network Authentication Required' // RFC 6585
};

/**
 * Error with an HTTP status, that `ctx.httpException()` will use for the response instead of `500`.
 * @example
 * // Respond with "418 I'm a Teapot"
 * throw new util.HTTPError(418);
 */
export class HTTPError extends Error {
  /**
   * HTTP status code, used for the response if the exception has not been handled.
   */
  status: number;

  constructor(status: number, message?: string) {
    super(message ?? httpStatusMessages[status]);
    this.name = 'HTTPError';
    this.status = status;
  }
}

/**
 * Create directory for generator commands, relative to the current working directory.
 * @example
 * await util.cliCreateDir('src/controllers');
 */
export async function cliCreateDir(path: string): Promise<void> {
  const dir = new Path(process.cwd(), ...path.split('/'));
  const {stdout} = process;
  if ((await dir.exists()) === true) {
    stdout.write(styleText('green', ' [exists]') + ` ${dir.toString()}\n`);
    return;
  }

  stdout.write(styleText('green', ' [mkdir]') + ` ${dir.toString()}\n`);
  await dir.mkdir({recursive: true});
}

/**
 * Create file for generator commands, relative to the current working directory. The content is a `@mojojs/template`
 * template, and existing files will not be overwritten.
 * @example
 * await util.cliCreateFile('src/index.js', 'console.log("<%= name %>");\n', {name: 'Mojo'});
 *
 * // Executable file
 * await util.cliCreateFile('run.sh', '#!/bin/sh\nnode src/index.js server\n', {}, {chmod: 0o744});
 */
export async function cliCreateFile(
  path: string,
  template: string,
  values: Record<string, any> = {},
  options: {chmod?: Mode} = {}
): Promise<void> {
  const file = new Path(process.cwd(), ...path.split('/'));
  const {stdout} = process;
  if ((await file.exists()) === true) {
    stdout.write(styleText('red', ' [exists]') + ` ${file.toString()}\n`);
    return;
  }

  stdout.write(styleText('green', ' [write]') + ` ${file.toString()}\n`);
  await file.writeFile(await Template.render(template, values));
  if (options.chmod !== undefined) {
    stdout.write(styleText('green', ' [chmod]') + ` ${file.toString()} (${options.chmod.toString(8)})\n`);
    await file.chmod(options.chmod);
  }
}

/**
 * Add missing values to `package.json` file for generator commands, existing ones are preserved.
 * @example
 * await util.cliFixPackage({
 *   scripts: {start: 'node src/index.js server'},
 *   dependencies: {'@mojojs/core': '^6.0.0'}
 * });
 */
export async function cliFixPackage(options: FixOptions = {}): Promise<void> {
  const file = new Path(process.cwd(), 'package.json');

  const {stdout} = process;
  let pkg: Record<string, any>;
  if ((await file.exists()) === false) {
    pkg = {};
  } else {
    pkg = JSON.parse((await file.readFile()).toString());
  }

  // All mojo.js applications are ESM
  pkg.type = 'module';

  for (const [name, value] of Object.entries(options)) {
    // String
    if (typeof value === 'string') {
      if (pkg[name] === undefined) pkg[name] = value;
    }
    // Array
    else if (Array.isArray(value)) {
      pkg[name] = [...new Set([...(pkg[name] ?? []), ...value])];
    }
    // Object
    else {
      if (pkg[name] === undefined) pkg[name] = {};
      for (const [key, val] of Object.entries(value)) {
        if (pkg[name][key] === undefined) pkg[name][key] = val;
      }
    }
  }

  stdout.write(styleText('green', ' [fixed]') + ` ${file.toString()}\n`);
  await file.writeFile(JSON.stringify(pkg, null, 2) + '\n');
}

/**
 * Get mojo.js `devDependencies` with a matching name, for use in generated applications.
 * @example
 * const deps = await util.devDependencies(/^(?:typescript|@types\/node)$/);
 */
export async function devDependencies(regex: RegExp): Promise<Record<string, string>> {
  const pkg = JSON.parse((await Path.currentFile().dirname().sibling('package.json').readFile('utf8')).toString());

  const deps: Record<string, string> = {};
  for (const [name, version] of Object.entries<string>(pkg.devDependencies)) {
    // Resolve npm aliases like "npm:typescript@^7.0.2" to the real package
    const alias = version.match(/^npm:(@?[^@]+)@(.+)$/);
    const [realName, realVersion] = alias === null ? [name, version] : [alias[1], alias[2]];
    if (regex.test(realName) === true) deps[realName] = realVersion;
  }

  return deps;
}

/**
 * Escape value for use in a URL path, slashes are only preserved with the `slash` option. Note that this function is
 * EXPERIMENTAL and might change without warning!
 * @example
 * // "foo%2Fbar%20baz"
 * util.escapePath('foo/bar baz');
 *
 * // "foo/bar%20baz"
 * util.escapePath('foo/bar baz', {slash: true});
 */
export function escapePath(value: string, options: {slash?: boolean} = {}): string {
  // These are also allowed in path segments (RFC 3986, section 3.3)
  const escaped = encodeURIComponent(String(value).toWellFormed()).replace(
    /%(?:24|26|2B|2C|3A|3B|3D|40)/g,
    decodeURIComponent
  );
  return options.slash === true ? escaped.replaceAll('%2F', '/') : escaped;
}

/**
 * Get location of an exception with the surrounding source code, or `null` if it is not available. The number of lines
 * before and after the location defaults to `3`.
 * @example
 * // Show where the exception was thrown
 * const context = await util.exceptionContext(error, {lines: 1});
 * if (context !== null) {
 *   console.log(`${context.file}:${context.line}`);
 *   for (const {num, code} of context.source) console.log(`${num}: ${code}`);
 * }
 */
export async function exceptionContext(
  error: Error,
  options: {lines?: number} = {}
): Promise<{file: string; line: number; column: number; source: {num: number; code: string}[]} | null> {
  // The message could contain lines that look like stack frames
  const {message, stack = ''} = error;
  const index = stack.indexOf(message);
  if (index < 0) return null;
  const frame = stack.slice(index + message.length).split('\n')[1] ?? '';
  const match = frame.match(/^\s*at .+ \(([^)]+):(\d+):(\d+)\)\s*$/);
  if (match === null || match[1].startsWith('file://') === false) return null;

  const lines = options.lines ?? 3;
  let file: Path;
  try {
    file = Path.fromFileURL(match[1]);
    const stat = await file.stat();
    if (stat.isFile() === false || stat.size > MAX_SOURCE_SIZE) return null;
  } catch {
    // Not every file URL is valid on every platform, and the file might not exist
    return null;
  }
  const lineNumber = parseInt(match[2]);
  const column = parseInt(match[3]);

  const startLine = lineNumber - lines <= 0 ? 1 : lineNumber - lines;
  const endLine = lineNumber + lines;

  const source: {num: number; code: string}[] = [];
  const context = {file: file.toString(), line: lineNumber, column, source};
  let currentLine = 0;
  for await (const line of file.lines({encoding: 'utf8'})) {
    currentLine++;
    if (currentLine < startLine) continue;
    if (currentLine > endLine) break;

    source.push({num: currentLine, code: line});
  }

  return context;
}

/**
 * Load the default exports of all JavaScript and TypeScript modules in the given directories, with relative paths as
 * names.
 * @example
 * // Load "models/users.js" and "models/admin/roles.js"
 * const models = await util.loadModules([app.home.child('models').toString()]);
 * const users = models.users;
 * const roles = models['admin/roles'];
 */
export async function loadModules(dirs: string[]): Promise<Record<string, any>> {
  const modules: Record<string, any> = {};

  for (const dir of dirs.map(path => new Path(path))) {
    if ((await dir.exists()) === false) continue;
    for await (const file of dir.list({recursive: true})) {
      if (/(?<!\.d)\.m?[jt]s$/.test(file.toString()) === false) continue;
      const imports = await import(file.toFileURL().toString());
      const name = dir
        .relative(file)
        .toArray()
        .join('/')
        .replace(/\.m?[jt]s$/, '');
      modules[name] = imports.default ?? null;
    }
  }

  return modules;
}

/**
 * Sleep asynchronously for a number of milliseconds.
 * @example
 * await util.sleep(1000);
 */
export const sleep = setTimeout;
