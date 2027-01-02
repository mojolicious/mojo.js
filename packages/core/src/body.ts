import type {FileUpload, JSONValue, UploadOptions} from './types.ts';
import {on} from 'node:events';
import {type Readable, Transform, type Writable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import zlib from 'node:zlib';
import {Params} from './body/params.ts';
import {Headers} from './headers.ts';
import {HTTPError} from './util.ts';
import {parseYAML} from './yaml.ts';
import DOM from '@mojojs/dom';
import busboy from 'busboy';

type FormIterator = AsyncIterableIterator<
  [string, FileUpload['file'], {filename: string; encoding: string; mimeType: string}]
>;

/**
 * HTTP message body base class.
 */
export class Body {
  /**
   * Automatically decompress message body with `gzip` content encoding, defaults to `true`.
   * @example
   * // Keep the body compressed
   * body.autoDecompress = false;
   * const gzipped = await body.buffer();
   */
  autoDecompress = true;
  /**
   * HTTP headers.
   * @example
   * // Get all headers as an object
   * const headers = body.headers.toObject();
   */
  headers: Headers;
  /**
   * Maximum message body size in bytes, after decompression, unlimited by default. Larger bodies cause a
   * `util.HTTPError` exception with status `413`.
   * @example
   * // Allow larger uploads for this request
   * ctx.req.maxMessageSize = 1024 * 1024 * 1024;
   */
  maxMessageSize: number | undefined = undefined;

  _form: Params | undefined = undefined;
  _stream: Readable;

  constructor(headers: string[], stream: Readable) {
    this._stream = stream;
    this.headers = new Headers(headers);
  }

  /**
   * Iterate over the chunks of the message body.
   * @example
   * // Read body in chunks
   * const parts = [];
   * for await (const chunk of body) {
   *   parts.push(chunk);
   * }
   * const buffer = Buffer.concat(parts);
   */
  async *[Symbol.asyncIterator](): AsyncIterableIterator<Buffer> {
    yield* this.createReadStream();
  }

  /**
   * Get message body as `Buffer` object.
   * @example
   * const buffer = await body.buffer();
   */
  async buffer(): Promise<Buffer> {
    return Buffer.concat(await this._consumeBody());
  }

  /**
   * Get message body as a readable stream, can only be used once.
   * @example
   * // Decode body as a stream
   * const stream = body.createReadStream();
   * stream.setEncoding('utf8').on('data', chunk => console.log(chunk));
   */
  createReadStream(): Readable {
    const body = this._decompressedStream();
    const max = this.maxMessageSize;
    if (max === undefined) return body;

    let size = 0;
    const limit = new Transform({
      transform(chunk, encoding, cb) {
        size += chunk.length;
        cb(size > max ? messageTooLarge() : null, chunk);
      }
    });
    body.on('error', error => limit.destroy(error));
    return body.pipe(limit);
  }

  /**
   * Get async iterator for uploaded files from message body.
   * @example
   * // Iterate over uploaded files
   * for await (const {fieldname, file, filename} of body.files()) {
   *   const parts = [];
   *   for await (const chunk of file) {
   *     parts.push(chunk);
   *   }
   *   const content = Buffer.concat(parts).toString();
   *   console.log(`${fieldname}: ${content}`);
   * }
   */
  async *files(options?: UploadOptions): AsyncIterableIterator<FileUpload> {
    if (this._isForm() === false) return;

    try {
      for await (const [fieldname, file, {filename, encoding, mimeType}] of this._formIterator(options)) {
        yield {fieldname, file, filename, encoding, mimetype: mimeType};
      }
    } catch (error) {
      if (!(error instanceof Error) || error.name !== 'AbortError') throw error;
    }
  }

  /**
   * Get form parameters from message body.
   * @example
   * // Get a specific parameter
   * const params = await body.form();
   * const foo = params.get('foo');
   */
  async form(options?: UploadOptions): Promise<Params> {
    if (this._form === undefined && this._isForm() === true) {
      // Files are skipped if nobody is listening for them
      const parser = this._parseForm(options);
      await new Promise<void>((resolve, reject) => parser.on('error', reject).on('close', resolve));
    }

    return this._params;
  }

  /**
   * Get HTTP header from message.
   * @example
   * // Get User-Agent header
   * const agent = body.get('User-Agent');
   */
  get(name: string): string | null {
    return this.headers.get(name);
  }

  /**
   * Get HTML message body as `@mojojs/dom` object.
   * @example
   * // Extract title
   * const dom = await body.html();
   * const title = dom.at('head > title').text();
   */
  async html(): Promise<DOM> {
    return new DOM(await this.text());
  }

  /**
   * Get JSON message body as parsed data structure.
   * @example
   * // Extract value
   * const data = await body.json();
   * const name = data.user.name;
   *
   * // With type
   * const user = await body.json<User>();
   */
  async json<T = JSONValue>(): Promise<T> {
    return JSON.parse((await this.buffer()).toString());
  }

  /**
   * Pipe message body to writable stream, resolves once everything has been written.
   * @example
   * // Write body to a file
   * await body.pipe(new Path('/tmp/body.txt').createWriteStream());
   */
  async pipe(writer: Writable): Promise<void> {
    // Like "stream.pipe()", never close the output of the process
    const end = writer !== process.stdout && writer !== process.stderr;
    await pipeline(this.createReadStream(), writer, {end});
  }

  /**
   * Set HTTP header for message.
   * @example
   * // Set Server header
   * body.set('Server', 'mojo.js');
   */
  set(name: string, value: string): this {
    this.headers.set(name, value);
    return this;
  }

  /**
   * Get message body as string, the charset defaults to `utf8`.
   * @example
   * const text = await body.text();
   *
   * // Different charset
   * const text = await body.text('latin1');
   */
  async text(charset: BufferEncoding = 'utf8'): Promise<string> {
    return (await this.buffer()).toString(charset);
  }

  /**
   * Get XML message body as `@mojojs/dom` object.
   * @example
   * // Extract title
   * const dom = await body.xml();
   * const title = dom.at('feed > title').text();
   */
  async xml(): Promise<DOM> {
    return new DOM(await this.text(), {xml: true});
  }

  /**
   * Get YAML message body as parsed data structure.
   * @example
   * const data = await body.yaml();
   */
  async yaml(): Promise<unknown> {
    return parseYAML((await this.buffer()).toString());
  }

  async _consumeBody(): Promise<Uint8Array[]> {
    const body = this._decompressedStream();
    const max = this.maxMessageSize ?? Infinity;

    // Another stream just to count would be a lot slower for small bodies
    const chunks: Uint8Array[] = [];
    let size = 0;
    return await new Promise((resolve, reject) => {
      body
        .on('data', chunk => {
          size += chunk.length;
          if (size > max) {
            body.pause();
            reject(messageTooLarge());
          } else {
            chunks.push(Buffer.from(chunk));
          }
        })
        .on('error', reject)
        .on('end', () => resolve(chunks));
    });
  }

  // The size has to be checked again after decompression, so small gzip bodies cannot unpack to huge ones
  _decompressedStream(): Readable {
    const stream = this._stream;
    if (stream.readableEnded === true) throw new Error('Request body has already been consumed');

    const max = this.maxMessageSize;
    if (max !== undefined && parseInt(this.get('Content-Length') ?? '0') > max) throw messageTooLarge();
    if (this.autoDecompress === false || this.get('content-encoding') !== 'gzip') return stream;

    const gunzip = zlib.createGunzip();
    stream.on('error', error => gunzip.destroy(error));
    return stream.pipe(gunzip);
  }

  _formIterator(options?: UploadOptions): FormIterator {
    const ac = new AbortController();
    const parser = this._parseForm(options);
    parser.on('close', () => ac.abort());
    // Files nobody is reading (yet) would otherwise cause an uncaught exception if the connection gets closed
    parser.on('file', (name: string, file: Readable) => file.on('error', () => {}));
    return on(parser, 'file', {signal: ac.signal}) as FormIterator;
  }

  _isForm(): boolean {
    const type = this.get('Content-Type');
    if (type === null) return false;
    return type.startsWith('application/x-www-form-urlencoded') || type.startsWith('multipart/form-data');
  }

  get _params(): Params {
    if (this._form === undefined) this._form = new Params();
    return this._form;
  }

  _parseForm(options?: UploadOptions): Writable {
    const type = this.get('Content-Type') ?? '';
    const params = this._params;

    // Many tiny parts or parameters could use large amounts of memory
    const parts = options?.limits?.parts ?? 1000;
    // busboy already reports the last allowed part
    const limits = {fields: parts, ...options?.limits, parts: parts + 1};
    // Browsers encode names as UTF-8 (RFC 7578, section 5.1)
    const bb = busboy({defParamCharset: 'utf8', headers: {'content-type': type}, limits});
    bb.on('field', (fieldname, val: string | undefined) => {
      // busboy could not decode the value
      if (val === undefined) bb.destroy(new HTTPError(415, 'Unsupported charset'));
      else params.append(fieldname, val);
    });
    bb.on('fieldsLimit', () => bb.destroy(new HTTPError(413, 'Maximum number of parameters exceeded')));
    bb.on('partsLimit', () => bb.destroy(new HTTPError(413, 'Maximum number of parts exceeded')));
    this.createReadStream()
      .on('error', error => bb.destroy(error))
      .pipe(bb);

    return bb;
  }
}

function messageTooLarge(): HTTPError {
  return new HTTPError(413, 'Maximum message size exceeded');
}
