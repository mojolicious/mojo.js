import type {JSONValue, WebSocketBackend} from './types.ts';
import type {UserAgentResponse} from './user-agent/response.ts';
import EventEmitter, {on} from 'node:events';
import {Readable} from 'node:stream';

interface WebSocketControlEvents {
  close: (this: WebSocket, ...args: any[]) => void;
  ping: (this: WebSocket, ...args: any[]) => void;
  pong: (this: WebSocket, ...args: any[]) => void;
}

interface WebSocketEvents extends WebSocketControlEvents {
  error: (this: WebSocket, error: Error) => void;
  message: (this: WebSocket, message: JSONValue | Buffer) => void;
}

declare interface WebSocketEventEmitter {
  on: <T extends keyof WebSocketEvents>(event: T, listener: WebSocketEvents[T]) => this;
  emit: <T extends keyof WebSocketEvents>(event: T, ...args: Parameters<WebSocketEvents[T]>) => boolean;
}

interface WebSocketOptions {
  isBuffered?: boolean;
  jsonMode: boolean;
  protocol?: string | null;
}

/**
 * WebSocket connection class, used by servers and the user-agent.
 */
class WebSocket extends EventEmitter implements WebSocketEventEmitter {
  /**
   * Response for WebSocket handshake, or `null` for connections accepted by a server.
   * @example
   * // Check negotiated subprotocol
   * const ws = await ua.websocket('/ws', {protocols: ['foo', 'bar']});
   * const protocol = ws.handshake.get('Sec-WebSocket-Protocol');
   */
  handshake: UserAgentResponse | null;
  /**
   * JSON mode, to encode and decode all messages automatically.
   */
  jsonMode: boolean;
  /**
   * Negotiated subprotocol, or `null` if there is none.
   * @example
   * // Check negotiated subprotocol
   * const ws = await ctx.accept({protocols: ['v2.chat', 'v1.chat']});
   * const isModern = ws.protocol === 'v2.chat';
   */
  protocol: string | null;

  _isBuffering = false;
  _isClosing = false;
  _messages: Readable | null = null;
  _ws: WebSocketBackend;

  constructor(ws: WebSocketBackend, handshake: UserAgentResponse | null, options: WebSocketOptions) {
    super({captureRejections: true});

    this.handshake = handshake;
    this.jsonMode = options.jsonMode ?? false;
    this.protocol = options.protocol ?? null;

    this._ws = ws;

    ws.on('error', error => this.emit('error', error));
    ws.on('message', this._safeMessageHandler.bind(this));

    const safeHandler = this._safeHandler;
    ws.on('close', safeHandler.bind(this, 'close'));
    ws.on('ping', safeHandler.bind(this, 'ping'));
    ws.on('pong', safeHandler.bind(this, 'pong'));

    if (options.isBuffered === true) this._bufferMessages();
  }

  /**
   * Iterate over all messages until the connection is closed.
   * @example
   * for await (const message of ws) {
   *   console.log(message);
   * }
   */
  async *[Symbol.asyncIterator](): AsyncIterableIterator<JSONValue | Buffer> {
    if (this._messages !== null) {
      for await (const [message] of this._messages.iterator({destroyOnReturn: false})) {
        yield message;
      }
      return;
    }

    try {
      for await (const [message] of this._messageIterator()) {
        yield message;
      }
    } catch (error) {
      if (!(error instanceof Error) || error.name !== 'AbortError') throw error;
    }
  }

  /**
   * Close WebSocket connection, with optional status code and reason.
   * @example
   * ws.close();
   *
   * // With status code and reason
   * ws.close(1000, 'Thanks!');
   */
  close(code?: number, reason?: string): void {
    this._ws.close(code, reason);

    // The closing handshake can't be finished while the connection is paused
    this._isClosing = true;
    if (this._messages !== null) this._ws.resume();
  }

  /**
   * Send WebSocket ping frame.
   * @example
   * // Keep connection alive
   * await ws.ping(Buffer.from('ping'));
   */
  async ping(data: Buffer): Promise<void> {
    return await new Promise(resolve => this._ws.ping(data, undefined, () => resolve()));
  }

  /**
   * Send WebSocket message, strings are sent as text and `Buffer` objects as binary messages. In JSON mode all values
   * will be serialized.
   * @example
   * // Text message
   * await ws.send('Hello World!');
   *
   * // Binary message
   * await ws.send(Buffer.from('Hello World!'));
   *
   * // JSON mode
   * await ws.send({hello: 'world'});
   */
  async send(message: any): Promise<void> {
    if (this.jsonMode === false) return await new Promise(resolve => this._ws.send(message, () => resolve()));
    return new Promise(resolve => this._ws.send(JSON.stringify(message), () => resolve()));
  }

  // Messages can arrive before the application is ready for them, so stop reading until they have been processed
  _bufferMessages(): void {
    const ws = this._ws;
    const messages = (this._messages = new Readable({highWaterMark: 1, objectMode: true, read: () => ws.resume()}));
    this._isBuffering = true;
    ws.on('close', () => messages.push(null));

    const listener = ([message]: [JSONValue | Buffer]) => {
      try {
        this.emit('message', message);
      } catch (error) {
        this.emit('error', error as Error);
      }
    };

    this.on('newListener', (event: string) => {
      if (event !== 'message' || this.listenerCount('message') > 0) return;
      messages.on('data', listener).resume();
    });

    // There might be a loop for the remaining messages
    this.on('removeListener', (event: string) => {
      if (event !== 'message' || this.listenerCount('message') > 0) return;
      messages.off('data', listener);
      if (this._isBuffering === true) messages.pause();
    });
  }

  _handleMessage(message: JSONValue | Buffer): void {
    if (this._messages === null) {
      this.emit('message', message);
    } else if (this._isClosing === false) {
      // A JSON message can be "null", which would end the stream
      if (this._messages.push([message]) === false) this._ws.pause();
    }
  }

  _messageIterator(): AsyncIterableIterator<(JSONValue | Buffer)[]> {
    const ac = new AbortController();

    this._ws.on('close', () => ac.abort());
    return on(this, 'message', {signal: ac.signal});
  }

  _safeHandler<T extends keyof WebSocketControlEvents>(event: T, ...args: Parameters<WebSocketControlEvents[T]>): void {
    try {
      this.emit(event, ...args);
    } catch (error) {
      this.emit('error', error as Error);
    }
  }

  _safeMessageHandler(message: Buffer, isBinary: boolean): void {
    try {
      if (this.jsonMode === false) {
        this._handleMessage(isBinary ? message : message.toString());
      } else {
        this._handleMessage(JSON.parse(message.toString()));
      }
    } catch (error) {
      this.emit('error', error as Error);
    }
  }

  // Messages nobody is waiting for are dropped from now on, a paused connection would not notice that it has been closed
  _stopBuffering(): void {
    this._isBuffering = false;
    this._messages?.resume();
  }
}

export {WebSocket};
