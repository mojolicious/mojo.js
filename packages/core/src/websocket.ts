import type {JSONValue, WebSocketBackend} from './types.ts';
import type {UserAgentResponse} from './user-agent/response.ts';
import EventEmitter, {on} from 'node:events';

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

  _ws: WebSocketBackend;

  constructor(ws: WebSocketBackend, handshake: UserAgentResponse | null, options: {jsonMode: boolean}) {
    super({captureRejections: true});

    this.handshake = handshake;
    this.jsonMode = options.jsonMode ?? false;

    this._ws = ws;

    ws.on('error', error => this.emit('error', error));
    ws.on('message', this._safeMessageHandler.bind(this));

    const safeHandler = this._safeHandler;
    ws.on('close', safeHandler.bind(this, 'close'));
    ws.on('ping', safeHandler.bind(this, 'ping'));
    ws.on('pong', safeHandler.bind(this, 'pong'));
  }

  /**
   * Iterate over all messages until the connection is closed.
   * @example
   * for await (const message of ws) {
   *   console.log(message);
   * }
   */
  async *[Symbol.asyncIterator](): AsyncIterableIterator<JSONValue | Buffer> {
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
        this.emit('message', isBinary ? message : message.toString());
      } else {
        this.emit('message', JSON.parse(message.toString()));
      }
    } catch (error) {
      this.emit('error', error as Error);
    }
  }
}

export {WebSocket};
