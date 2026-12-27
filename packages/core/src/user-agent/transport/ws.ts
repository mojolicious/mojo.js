import type {UserAgentWebSocketOptions} from '../../types.ts';
import type {Socket} from 'node:net';
import {WebSocket} from '../../websocket.ts';
import {UserAgentResponse} from '../response.ts';
import WS from 'ws';

/**
 * WebSocket transport class.
 */
export class WSTransport {
  /**
   * Establish WebSocket connection. No messages will be received before the optional handshake callback is finished.
   */
  async connect(
    config: UserAgentWebSocketOptions,
    onHandshake?: (res: UserAgentResponse) => Promise<void>
  ): Promise<WebSocket> {
    // UNIX domain socket
    if (config.socketPath !== undefined) {
      config.url = new URL(`ws+unix://${config.socketPath}:${new URL(config.url ?? '').pathname}`);
    }

    const ws = new WS(config.url ?? '', config.protocols, {headers: config.headers});
    return await new Promise((resolve, reject) => {
      let handshake: UserAgentResponse;
      let socket: Socket;

      ws.on('upgrade', res => {
        handshake = new UserAgentResponse({
          body: res,
          headers: res.rawHeaders,
          httpVersion: res.httpVersion,
          statusCode: res.statusCode ?? 200,
          statusMessage: res.statusMessage ?? 'OK'
        });
        socket = res.socket;
      });
      ws.on('error', reject);

      ws.on('open', () => {
        // Workaround for a race condition where the first message arrives before the promise resolves
        socket.pause();
        Promise.resolve(onHandshake?.(handshake)).then(() => {
          queueMicrotask(() => socket.resume());
          const protocol = handshake.get('Sec-WebSocket-Protocol');
          resolve(new WebSocket(ws, handshake, {jsonMode: config.json ?? false, protocol}));
        }, reject);
      });
    });
  }
}
