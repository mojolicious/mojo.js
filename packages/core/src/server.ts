import type {MojoApp, MojoContext, ServerOptions, ServerResponseBody} from './types.ts';
import type {Socket} from 'node:net';
import cluster from 'node:cluster';
import http from 'node:http';
import https from 'node:https';
import os from 'node:os';
import {pipeline, Stream, type Readable} from 'node:stream';
import {URL} from 'node:url';
import {ServerRequest} from './server/request.ts';
import {ServerResponse} from './server/response.ts';
import {WebSocket} from './websocket.ts';
import Path from '@mojojs/path';
import {termEscape} from '@mojojs/util';
import {WebSocketServer} from 'ws';

type ListenArgs = any[];

/*
To regenerate the certificate run this command:
openssl req -x509 -newkey rsa:4096 -nodes -sha256 -out development.crt -keyout development.key -days 7300
  -subj '/CN=localhost'
*/
const certs = Path.currentFile().dirname().sibling('vendor', 'certs');
const devCert = certs.child('development.crt').toString();
const devKey = certs.child('development.key').toString();

class HandshakeError extends Error {}

/**
 * HTTP and WebSocket server class.
 */
export class Server {
  /**
   * Application this server handles.
   */
  app: MojoApp;
  /**
   * Limit the amount of time the parser will wait to receive the complete HTTP headers, defaults to `60000`
   * (60 seconds).
   * @example
   * server.headersTimeout = 10000;
   */
  headersTimeout: number | undefined;
  /**
   * Limit the amount of time of inactivity a server needs to wait for additional incoming data, after it has finished
   * writing the last response, before a socket will be destroyed, defaults to `5000` (5 seconds).
   * @example
   * server.keepAliveTimeout = 30000;
   */
  keepAliveTimeout: number | undefined;
  /**
   * Maximum number of requests a socket can handle before closing the keep-alive connection, defaults to `0`
   * (unlimited).
   * @example
   * server.maxRequestsPerSocket = 100;
   */
  maxRequestsPerSocket: number | undefined;
  /**
   * Maximum WebSocket message size in bytes, defaults to `262144` (256 KiB). Connections exceeding the limit are closed
   * with status `1009`.
   * @example
   * server.maxWebSocketSize = 1024 * 1024;
   */
  maxWebSocketSize: number;
  /**
   * Limit the amount of time for receiving the entire request from the client, defaults to `300000` (300 seconds).
   * @example
   * server.requestTimeout = 60000;
   */
  requestTimeout: number | undefined;
  /**
   * Trust the `X-Forwarded-For` and `X-Forwarded-Proto` headers of a reverse proxy, defaults to `false`.
   * @example
   * server.reverseProxy = true;
   */
  reverseProxy: boolean;
  /**
   * URLs the server is listening on, available once it has been started.
   * @example
   * // Get random port
   * const server = new Server(app, {listen: ['http://127.0.0.1'], quiet: true});
   * await server.start();
   * const port = server.urls[0].port;
   */
  urls: URL[] = [];

  _cluster: boolean;
  _listen: string[];
  _servers: (http.Server | https.Server)[] = [];
  _quiet: boolean;
  _workers: number;

  /**
   * Create a new server for application.
   * @example
   * // Start a server on port 8080
   * const server = new Server(app, {listen: ['http://*:8080']});
   * await server.start();
   */
  constructor(app: MojoApp, options: ServerOptions = {}) {
    this.app = app;
    this.headersTimeout = options.headersTimeout;
    this.keepAliveTimeout = options.keepAliveTimeout;
    this.maxRequestsPerSocket = options.maxRequestsPerSocket;
    this.maxWebSocketSize = options.maxWebSocketSize ?? 256 * 1024;
    this.requestTimeout = options.requestTimeout;
    this.reverseProxy = options.reverseProxy ?? false;

    this._cluster = options.cluster ?? false;
    this._listen = options.listen ?? ['http://*:3000'];
    this._servers = [];
    this._quiet = options.quiet ?? false;
    this._workers = options.workers ?? os.cpus().length;
  }

  /**
   * Turn URL into arguments for the `listen` method of Node.js servers.
   */
  static listenArgsForURL(location: URL | string): ListenArgs {
    const listen = [];

    const url = new URL(location);
    const {hostname, protocol, searchParams} = url;

    // URL objects drop the default port of a scheme, so we need one without a default port
    const {port} = new URL(location.toString().replace(/^https?:/i, 'tcp:'));

    if (protocol === 'http+unix:') {
      listen.push({path: urlToSocketPath(url)});
    } else if (port === '' && searchParams.has('fd') === true) {
      listen.push({fd: parseInt(searchParams.get('fd') ?? '')});
    } else {
      listen.push(port === '' ? undefined : parseInt(port));
      listen.push(hostname === '*' ? '0.0.0.0' : hostname.replace(/^\[/, '').replace(/]$/, ''));
    }

    return listen;
  }

  /**
   * Start server.
   * @example
   * // Listen on multiple locations
   * const listen = ['http://*:3000', 'https://*:4000?cert=/tmp/domain.crt&key=/tmp/domain.key'];
   * const server = new Server(app, {listen});
   * await server.start();
   */
  async start(): Promise<void> {
    const {app} = this;
    await app.hooks.serverStart(app);
    if (this._cluster === true && cluster.isPrimary === true) {
      for (let i = 0; i < this._workers; i++) cluster.fork();
    } else {
      await app.warmup();
      for (const location of this._listen) {
        await this._createServer(location);
      }
    }
  }

  /**
   * Stop server, resolves once all connections have been closed.
   * @example
   * await server.stop();
   */
  async stop(): Promise<void> {
    // Workers finish their requests first, and would otherwise keep running forever
    if (this._cluster === true && cluster.isPrimary === true) {
      await new Promise<void>(resolve => cluster.disconnect(resolve));
    }

    await Promise.all(this._servers.map(async server => await new Promise(resolve => server.close(resolve))));

    // Clean up UNIX domain sockets
    for (const url of this.urls) {
      if (url.protocol === 'http+unix') await new Path(urlToSocketPath(url)).rm();
    }

    const {app} = this;
    await app.hooks.serverStop(app);
  }

  async _acceptWebSocket(
    ctx: MojoContext,
    req: http.IncomingMessage,
    socket: Socket,
    head: Buffer,
    options: {isBuffered?: boolean; jsonMode: boolean}
  ): Promise<WebSocket> {
    const {res} = ctx;
    await res.upgrade();

    // Subprotocols are negotiated by the application, and sent with all the other headers
    const wss = new WebSocketServer({
      handleProtocols: () => false,
      maxPayload: this.maxWebSocketSize,
      noServer: true
    });
    wss.on('headers', lines => lines.push(...headerLines(res)));
    wss.handleUpgrade(req, socket, head, ws => {
      const protocol = res.headers.get('Sec-WebSocket-Protocol');
      ctx.handleUpgrade(new WebSocket(ws, null, {...options, protocol}));
    });

    const {ws} = ctx;
    if (ws === null) throw new HandshakeError('WebSocket handshake failed');
    return ws;
  }

  async _createServer(location: string): Promise<void> {
    const url = new URL(location);

    let isHttps = false;
    const options: https.ServerOptions = {};
    if (url.protocol === 'https:') {
      const {searchParams} = url;
      options.cert = await new Path(searchParams.get('cert') ?? devCert).readFile();
      options.key = await new Path(searchParams.get('key') ?? devKey).readFile();
      isHttps = true;
    }

    const server = ((isHttps ? https : http) as any).createServer(options, this._handleRequest.bind(this));
    this._servers.push(server);

    // Otherwise some versions of Node.js silently ignore headers after the limit (the total size is limited as well)
    server.maxHeadersCount = 0;

    if (this.maxRequestsPerSocket !== undefined) server.maxRequestsPerSocket = this.maxRequestsPerSocket;
    if (this.headersTimeout !== undefined) server.headersTimeout = this.headersTimeout;
    if (this.keepAliveTimeout !== undefined) server.keepAliveTimeout = this.keepAliveTimeout;
    if (this.requestTimeout !== undefined) server.requestTimeout = this.requestTimeout;

    server.on('upgrade', this._handleUpgrade.bind(this));

    if (process.env.MOJO_SERVER_DEBUG === '1') {
      server.on('connection', (socket: Socket) => {
        const stderr = process.stderr;
        socket.on('data', (chunk: string) => stderr.write(termEscape(`-- Server <<< Client\n${chunk}`)));
        const write = socket.write;
        socket.write = (chunk: string | Uint8Array, ...args: any[]) => {
          stderr.write(termEscape(`-- Server >>> Client\n${chunk}`));
          return write.apply(socket, [chunk, ...args] as any);
        };
      });
    }

    return new Promise(resolve => {
      server.listen(...Server.listenArgsForURL(location), () => {
        const address = server.address();

        // UNIX domain socket
        let realLocation: URL | undefined;
        if (typeof address === 'string') {
          realLocation = new URL(`http+unix://${address}`);
        }

        // TCP socket
        else if (address !== null && typeof address === 'object') {
          const host = address.family === 'IPv6' ? `[${address.address}]` : address.address;
          realLocation = new URL(`${url.protocol}//${host}:${address.port}`);
        } else {
          throw new Error('Unknown server address');
        }

        this.urls.push(realLocation);

        if (this._quiet === false) {
          if (this._cluster === true) {
            console.log(`[${process.pid}] Web application available at ${realLocation}`);
          } else {
            console.log(`Web application available at ${realLocation}`);
          }
        }

        resolve();
      });
    });
  }

  _handleRequest(req: http.IncomingMessage, raw: http.ServerResponse): void {
    const {app} = this;
    const {socket} = req;
    const ctx = app.newContext(
      this._prepareRequest(req, socket, false),
      new ServerResponse((res: ServerResponse, body: ServerResponseBody) => {
        sendResponse(res, body, raw);
      }),
      {name: 'server', req, res: raw}
    );
    raw.on('close', () => ctx.emit('finish'));
    app.handleRequest(ctx).catch(error => ctx.exception(error));
  }

  private _handleUpgrade(req: http.IncomingMessage, socket: Socket, head: Buffer): void {
    // Clients can close the connection at any time, and without a listener that would be an uncaught exception
    socket.on('error', () => {});

    const {app} = this;
    const ctx = app.newContext(
      this._prepareRequest(req, socket, true),
      new ServerResponse(
        (res: ServerResponse, body: ServerResponseBody) => {
          sendResponse(res, body, new http.ServerResponse(req));
        },
        jsonMode => this._acceptWebSocket(ctx, req, socket, head, {isBuffered: true, jsonMode})
      ),
      {name: 'server'}
    );

    app
      .handleRequest(ctx)
      .then(async () => {
        if (ctx.isEstablished === true) {
          ctx.ws?._stopBuffering();
        } else if (ctx.isAccepted === true) {
          await this._acceptWebSocket(ctx, req, socket, head, {jsonMode: ctx.jsonMode});
        } else {
          socket.destroy();
        }
      })
      .catch(error => {
        // The client is gone, or there has already been an error response
        if (error instanceof HandshakeError) {
          ctx.log.debug(error.message);
          return true;
        }
        if (ctx.isEstablished === false) socket.destroy();
        return ctx.exception(error);
      });
  }

  _prepareRequest(req: http.IncomingMessage, socket: Socket, isWebSocket: boolean): ServerRequest {
    return new ServerRequest({
      body: req,
      headers: req.rawHeaders,
      isSecure: (socket as any).encrypted ?? false,
      isWebSocket: isWebSocket,
      method: req.method,
      remoteAddress: socket.remoteAddress,
      reverseProxy: this.reverseProxy,
      url: req.url
    });
  }
}

// The "ws" package does not validate headers
function headerLines(res: ServerResponse): string[] {
  const headers = res.headers.toArray();
  const lines: string[] = [];
  for (let i = 0; i < headers.length; i += 2) {
    const name = headers[i];
    const value = headers[i + 1];
    http.validateHeaderName(name);
    http.validateHeaderValue(name, value);
    lines.push(`${name}: ${value}`);
  }
  return lines;
}

function sendHeaders(res: ServerResponse, raw: http.ServerResponse): void {
  const statusCode = res.statusCode;
  const statusMessage = res.statusMessage;
  const headers = res.headers.toArray();

  try {
    if (statusMessage === null) {
      raw.writeHead(statusCode, headers);
    } else {
      raw.writeHead(statusCode, statusMessage, headers);
    }
  } catch (error) {
    // The response counts as sent already, so close the connection instead of letting the client wait forever
    raw.destroy();
    throw error;
  }
}

function sendResponse(res: ServerResponse, body: ServerResponseBody, raw: http.ServerResponse): void {
  if (typeof body === 'string' || Buffer.isBuffer(body)) {
    res.length(Buffer.byteLength(body));
    sendHeaders(res, raw);
    raw.end(body);
  } else if (body instanceof Stream) {
    sendHeaders(res, raw);

    // Client is gone or does not expect any content
    if (raw.destroyed === true || raw.req.method === 'HEAD') {
      (body as Readable).on('error', () => {}).destroy();
      raw.end();
      return;
    }

    // Both streams need to be cleaned up, and only aborted connections are expected
    pipeline(body as Readable, raw, error => {
      if (
        error === undefined ||
        error === null ||
        (error as NodeJS.ErrnoException).code === 'ERR_STREAM_PREMATURE_CLOSE'
      ) {
        return;
      }
      res._ctx?.deref()?.log.error(`Response stream failed: ${error.stack}`);
    });
  } else {
    sendHeaders(res, raw);
    raw.end();
  }
}

function urlToSocketPath(url: URL): string {
  return url.host + url.pathname;
}
