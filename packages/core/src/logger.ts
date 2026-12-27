import type {WriteStream} from 'node:fs';
import assert from 'node:assert';
import {styleText} from 'node:util';

interface LogContext {
  requestId?: string;
  [key: string]: any;
}
interface LogEvent extends LogContext {
  level: string;
  time: string;
  msg: string;
}
type LogFormatter = (data: LogEvent, destination: NodeJS.WritableStream) => string;

const LEVEL: Record<string, number> = {
  fatal: 2,
  error: 3,
  warn: 4,
  info: 5,
  debug: 6,
  trace: 7
};

/**
 * A simple logger class. The log level can also be changed with the `MOJO_LOG_LEVEL` environment variable, which has
 * precedence over the `level` option.
 * @example
 * // Log to a file
 * const log = new Logger({destination: createWriteStream('/tmp/mojo.log'), level: 'warn'});
 * log.error('Something went wrong');
 */
export class Logger {
  /**
   * Log destination stream, defaults to `STDERR`.
   * @example
   * // Log to STDOUT
   * app.log.destination = process.stdout;
   */
  destination: NodeJS.WritableStream;
  /**
   * Log formatter, a function that turns log messages into strings. Defaults to `Logger.colorFormatter`.
   * @example
   * // Log without colors
   * app.log.formatter = Logger.stringFormatter;
   *
   * // Custom format
   * app.log.formatter = ({level, msg, time}) => `${time} ${level}: ${msg}\n`;
   */
  formatter: LogFormatter;
  /**
   * The last few logged messages, only recorded if the `historySize` option has been used.
   * @example
   * // Show the most recent message
   * const {level, msg} = app.log.history.at(-1);
   */
  history: LogEvent[] = [];

  _capture: CapturedLogs | undefined = undefined;
  _historySize: number | undefined;
  _level = 7;

  /**
   * Create a new logger.
   */
  constructor(
    options: {destination?: WriteStream; formatter?: LogFormatter; historySize?: number; level?: string} = {}
  ) {
    this.destination = options.destination ?? process.stderr;
    this.formatter = options.formatter ?? Logger.colorFormatter;
    this.level = process.env.MOJO_LOG_LEVEL ?? options.level ?? 'trace';

    this._historySize = options.historySize;
  }

  /**
   * Capture log messages for as long as the returned object has not been stopped, useful for testing log messages. The
   * level defaults to the current one, and is restored afterwards.
   * @example
   * // Test log messages
   * const logs = app.log.capture('debug');
   * app.log.debug('It works');
   * logs.stop();
   * assert.match(logs.toString(), /It works/);
   */
  capture(level: string = this.level): CapturedLogs {
    if (this._capture !== undefined) throw new Error('Log messages are already being captured');

    const original = this.level;
    this.level = level;

    this._capture = new CapturedLogs(() => {
      this.level = original;
      this._capture = undefined;
    });

    return this._capture;
  }

  /**
   * Create a child logger that will include context information with every log message.
   * @example
   * // Log with request id
   * const log = app.log.child({requestId: 'abc123'});
   * log.info('It works');
   */
  child(context: LogContext): ChildLogger {
    return new ChildLogger(this, context);
  }

  /**
   * Log formatter with color highlighting, colors are only used if the destination supports them.
   * @example
   * app.log.formatter = Logger.colorFormatter;
   */
  static colorFormatter(data: LogEvent, destination: NodeJS.WritableStream = process.stderr): string {
    const formatted = Logger.stringFormatter(data);
    const {level} = data;
    const color = level === 'error' || level === 'fatal' ? 'red' : level === 'warn' ? 'yellow' : null;
    if (color === null) return formatted;

    // Keep the trailing newline outside of the color codes, and only use colors if the destination supports them
    return styleText(color, formatted.slice(0, -1), {stream: destination as NodeJS.WriteStream}) + '\n';
  }

  /**
   * Log `debug` message.
   * @example
   * app.log.debug('You screwed up, but that is ok');
   */
  debug(msg: string, context?: LogContext): void {
    if (this._level >= LEVEL.debug) this._log('debug', msg, context);
  }

  /**
   * Log formatter without color highlighting.
   * @example
   * app.log.formatter = Logger.stringFormatter;
   */
  static stringFormatter(data: LogEvent): string {
    const id = data.requestId === undefined ? '' : `[${data.requestId}] `;
    return escapeControl(`[${data.time}] [${data.level}] ${id}${data.msg}\n`);
  }

  /**
   * Log formatter for systemd, with a syslog priority in front of every message.
   * @example
   * app.log.formatter = Logger.systemdFormatter;
   */
  static systemdFormatter(data: LogEvent): string {
    const id = data.requestId === undefined ? '' : `[${data.requestId}] `;
    return escapeControl(`<${LEVEL[data.level]}>[${data.level.substring(0, 1)}] ${id}${data.msg}\n`);
  }

  /**
   * Log `error` message.
   * @example
   * app.log.error('You really screwed up this time');
   */
  error(msg: string, context?: LogContext): void {
    if (this._level >= LEVEL.error) this._log('error', msg, context);
  }

  /**
   * Log `fatal` message.
   * @example
   * app.log.fatal('Its over...');
   */
  fatal(msg: string, context?: LogContext): void {
    if (this._level >= LEVEL.fatal) this._log('fatal', msg, context);
  }

  /**
   * Log `info` message.
   * @example
   * app.log.info('You are bad, but you prolly know already');
   */
  info(msg: string, context?: LogContext): void {
    if (this._level >= LEVEL.info) this._log('info', msg, context);
  }

  /**
   * JSON log formatter, with one object per line.
   * @example
   * app.log.formatter = Logger.jsonFormatter;
   */
  static jsonFormatter(data: LogEvent): string {
    return JSON.stringify(data) + '\n';
  }

  /**
   * Currently active log level, messages with a lower level are ignored. Available levels are `trace`, `debug`, `info`,
   * `warn`, `error` and `fatal`, in that order.
   * @example
   * // Only log warnings and errors
   * app.log.level = 'warn';
   */
  get level(): string {
    return Object.keys(LEVEL).find(key => LEVEL[key] === this._level) as string;
  }

  set level(level: string) {
    assert(LEVEL[level] !== undefined, `Unsupported log level "${level}"`);
    this._level = LEVEL[level];
  }

  /**
   * Log `trace` message.
   * @example
   * app.log.trace('Whatever');
   */
  trace(msg: string, context?: LogContext): void {
    if (this._level >= LEVEL.trace) this._log('trace', msg, context);
  }

  /**
   * Log `warn` message.
   * @example
   * app.log.warn('Dont do that Dave...');
   */
  warn(msg: string, context?: LogContext): void {
    if (this._level >= LEVEL.warn) this._log('warn', msg, context);
  }

  _log(level: string, msg: string, context?: LogContext): void {
    const data: LogEvent = {...context, time: new Date().toISOString(), msg, level};

    if (this._historySize !== undefined) {
      const history = this.history;
      history.push(data);
      const maxHistorySize = this._historySize;
      const historySize = history.length;
      if (historySize > maxHistorySize) history.splice(0, historySize - maxHistorySize);
    }

    const formatted = this.formatter(data, this.destination);
    if (this._capture === undefined) {
      this.destination.write(formatted);
    } else {
      this._capture.push(formatted);
    }
  }
}

/**
 * Captured log message class.
 */
class CapturedLogs extends Array<string> {
  _cb: () => void;
  _stopped = false;

  constructor(cb: () => void) {
    super();
    this._cb = cb;
  }

  /**
   * Stop capturing log messages, and restore the original log level.
   */
  stop(): void {
    if (this._stopped === true) return;
    this._cb();
    this._stopped = true;
  }

  /**
   * Turn log messages into a string.
   */
  toString(): string {
    return this.join('');
  }
}

/**
 * Child logger class, available as `ctx.log`.
 */
export class ChildLogger {
  /**
   * Logger to send messages to.
   */
  parent: Logger;
  /**
   * Context information to include with every message.
   */
  context: LogContext;

  constructor(parent: Logger, context: LogContext) {
    this.parent = parent;
    this.context = context;
  }

  /**
   * Log `debug` message.
   */
  debug(msg: string): void {
    this.parent.debug(msg, this.context);
  }

  /**
   * Log `error` message.
   */
  error(msg: string): void {
    this.parent.error(msg, this.context);
  }

  /**
   * Log `fatal` message.
   */
  fatal(msg: string): void {
    this.parent.fatal(msg, this.context);
  }

  /**
   * Log `info` message.
   */
  info(msg: string): void {
    this.parent.info(msg, this.context);
  }

  /**
   * Log `trace` message.
   */
  trace(msg: string): void {
    this.parent.trace(msg, this.context);
  }

  /**
   * Log `warn` message.
   */
  warn(msg: string): void {
    this.parent.warn(msg, this.context);
  }
}

// Terminals could interpret control characters, only line breaks and tabs are harmless
function escapeControl(value: string): string {
  return value.replace(
    // eslint-disable-next-line no-control-regex
    /[\x00-\x08\x0b-\x1f\x7f-\x9f]/g,
    char => '\\x' + char.charCodeAt(0).toString(16).padStart(2, '0')
  );
}
