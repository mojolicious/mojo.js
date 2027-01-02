import type {MojoContext} from './types.ts';
import Path from '@mojojs/path';

type AssetIndex = Record<string, string>;

// Default chunk size of file streams
const MAX_BUFFER_SIZE = 65536;

/**
 * Static file server class, available as `app.static`.
 */
export class Static {
  /**
   * Subdirectory used for all static assets, defaults to `assets`.
   * @example
   * app.static.assetDir = 'dist';
   */
  assetDir = 'assets';
  /**
   * Prefix to use for all static files, defaults to `/static`.
   * @example
   * // Serve static files without a prefix
   * app.static.prefix = '/';
   */
  prefix = '/static';
  /**
   * Directories to serve static files from, first one has the highest precedence.
   * @example
   * // Add another "public" directory
   * app.static.publicPaths.push(app.home.child('more-files').toString());
   *
   * // Add another "public" directory with higher precedence
   * app.static.publicPaths.unshift(app.home.child('themes', 'blue').toString());
   */
  publicPaths = [Path.currentFile().sibling('..', 'vendor', 'public').toString()];

  _assets: AssetIndex | undefined;

  /**
   * Get static asset path with prefix, file names with checksum are found automatically.
   * @example
   * // "/static/assets/app.js"
   * app.static.assetPath('app.js');
   */
  assetPath(path: string): string {
    if (path.startsWith('/') === false) path = '/' + path;
    const assets = this._assets;
    if (assets !== undefined && assets[path] !== undefined) return this._prefix + '/' + this.assetDir + assets[path];
    return this._prefix + '/' + this.assetDir + path;
  }

  /**
   * Serve static files, returns `false` if there is no matching file. Used by `app.handleRequest()`.
   */
  async dispatch(ctx: MojoContext): Promise<boolean> {
    const {method, path} = ctx.req;
    const prefix = `${this._prefix}/`;
    if (path.startsWith(prefix) === false) return false;
    if (method !== 'GET' && method !== 'HEAD') return false;

    // Only canonical paths are served, so access checks can rely on the path they have seen
    const relativePath = path.slice(prefix.length);
    if (/(?:^|\/)\.{0,3}(?:\/|$)|\\/.test(relativePath) === true) return false;

    for (const dir of this.publicPaths) {
      const file = new Path(dir, relativePath);
      if ((await file.isReadable()) !== true || (await file.stat()).isDirectory() === true) continue;

      // Development assets will be rebuilt a lot, do not let browsers cache them
      if (ctx.app.mode === 'development' && relativePath.startsWith(this.assetDir)) {
        ctx.res.set('Cache-Control', 'no-cache');
      }

      await this.serveFile(ctx, file);
      return true;
    }

    return false;
  }

  /**
   * Get static file path with prefix.
   * @example
   * // "/static/images/logo.png"
   * app.static.filePath('images/logo.png');
   */
  filePath(path: string): string {
    if (path.startsWith('/') === false) path = '/' + path;
    return this._prefix + path;
  }

  /**
   * Check freshness of request by comparing the `If-None-Match` and `If-Modified-Since` request headers to the `ETag`
   * and `Last-Modified` response headers, which are set automatically.
   * @example
   * // Only render the response if the client does not have it already
   * if (app.static.isFresh(ctx, {etag: 'abc', lastModified: new Date(1356048000000)})) {
   *   await ctx.res.status(304).send();
   * } else {
   *   await ctx.render({text: 'Hello Mojo!'});
   * }
   */
  isFresh(ctx: MojoContext, options: {etag?: string; lastModified?: Date} = {}): boolean {
    const {etag, lastModified} = options;

    const {req, res} = ctx;
    if (etag !== undefined) res.set('Etag', `"${etag}"`);
    if (lastModified !== undefined) res.set('Last-Modified', lastModified.toUTCString());

    // If-None-Match
    const ifNoneMatch = req.get('If-None-Match');
    // If-Modified-Since must be ignored when If-None-Match is present, even without an ETag (RFC 9110)
    if (ifNoneMatch !== null) {
      if (etag === undefined) return false;
      // Weak comparison, because proxies like nginx turn ETags into weak ones when compressing responses
      const etags = ifNoneMatch.split(',').map(value => value.trim().replace(/^W\//, '').replaceAll('"', ''));
      return etags.some(match => match === etag || match === '*');
    }

    // If-Modified-Since
    const ifModifiedSince = req.get('If-Modified-Since');
    if (options.lastModified !== undefined && ifModifiedSince !== null) {
      const epoch = Date.parse(ifModifiedSince);
      if (isNaN(epoch)) return false;
      // HTTP dates have no milliseconds
      if (epoch >= Math.floor(options.lastModified.getTime() / 1000) * 1000) return true;
    }

    return false;
  }

  /**
   * Serve a specific file with support for `ETag`, `If-Modified-Since` and `Range`, usually called with
   * `ctx.sendFile()`.
   */
  async serveFile(ctx: MojoContext, file: Path): Promise<void> {
    const {app} = ctx;
    if ((await app.hooks.runHook('static:before', ctx, file)) === true) return;

    const stat = await file.stat();
    const length = stat.size;
    if (typeof length !== 'number') return await this._rangeNotSatisfiable(ctx);
    const type = app.mime.extType(file.extname().replace('.', '')) ?? 'application/octet-stream';
    const range = ctx.req.get('Range');

    // Last-Modified and Etag
    const {res} = ctx;
    res.set('Accept-Ranges', 'bytes');
    const lastModified = stat.mtime;
    // Size too, because reproducible builds often give all files the same modification time
    const etag = `${lastModified.getTime()}-${length}`;
    if (this.isFresh(ctx, {etag, lastModified})) {
      await res.status(304).send();
      return;
    }

    // Entire file (Range headers that cannot be parsed are ignored)
    const bytes = range === null ? null : range.match(/^bytes=(?:(\d+)-(\d*)|-(\d+))/);
    if (bytes === null) {
      // Small files fit into a single chunk, so a stream would just be overhead
      const body = length <= MAX_BUFFER_SIZE ? await file.readFile() : file.createReadStream();
      await res.status(200).length(length).type(type).send(body);
      return;
    }

    // Suffix range for the last bytes of the file
    let start: number, end: number;
    if (bytes[3] !== undefined) {
      start = Math.max(length - parseInt(bytes[3]), 0);
      end = length - 1;
    } else {
      start = parseInt(bytes[1]);
      end = bytes[2] === '' ? length - 1 : Math.min(parseInt(bytes[2]), length - 1);
    }

    // Not satisfiable (also empty files)
    if (start > end) return await this._rangeNotSatisfiable(ctx, length);

    // Range
    await res
      .status(206)
      .length(end - start + 1)
      .type(type)
      .set('Content-Range', `bytes ${start}-${end}/${length}`)
      .send(file.createReadStream({start, end}));
  }

  /**
   * Prepare static assets, usually called automatically.
   */
  async warmup(): Promise<void> {
    const assets: AssetIndex = (this._assets = {});

    const {assetDir} = this;
    for (const publicPath of this.publicPaths) {
      const assetPath = new Path(publicPath, assetDir);
      if ((await assetPath.exists()) === false) continue;

      for await (const assetFile of assetPath.list({recursive: true})) {
        const parts = assetPath.relative(assetFile).toArray();
        const len = parts.length;
        const prefix = len > 1 ? parts.slice(0, len - 1).join('/') : '';

        const match = parts[len - 1].match(/^([^.]+)\.([^.]+)\.(.+)$/);
        if (match === null) continue;

        const name = `${match[1]}.${match[3]}`;
        const short = prefix === '' ? `/${name}` : `/${prefix}/${name}`;
        const long = '/' + parts.join('/');

        if (assets[short] === undefined || match[2] === 'development') assets[short] = long;
      }
    }
  }

  // The prefix can end with a slash
  get _prefix(): string {
    return this.prefix.replace(/\/$/, '');
  }

  async _rangeNotSatisfiable(ctx: MojoContext, size?: number): Promise<void> {
    if (size !== undefined) ctx.res.set('Content-Range', `bytes */${size}`);
    await ctx.res.status(416).send();
  }
}
