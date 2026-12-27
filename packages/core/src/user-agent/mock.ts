import type {App} from '../app.ts';
import type {ServerOptions, UserAgentOptions} from '../types.ts';
import {Server} from '../server.ts';
import {UserAgent} from '../user-agent.ts';

/**
 * Mock user-agent class, for sending requests to an application without having to start a server first.
 */
export class MockUserAgent extends UserAgent {
  /**
   * Server to use for mock requests.
   */
  server: Server | undefined = undefined;

  constructor(options?: UserAgentOptions) {
    super(options);

    this.server = undefined;
  }

  /**
   * Stop mock server automatically.
   * @example
   * await using ua = await app.newMockUserAgent();
   */
  async [Symbol.asyncDispose]() {
    await this.stop();
  }

  /**
   * Create a new mock user-agent, usually called with `app.newMockUserAgent()`.
   * @example
   * const ua = await MockUserAgent.newMockUserAgent(app, {maxRedirects: 5});
   */
  static async newMockUserAgent(
    app: App,
    options?: UserAgentOptions,
    serverOptions?: ServerOptions
  ): Promise<MockUserAgent> {
    return await new MockUserAgent(options).start(app, serverOptions);
  }

  /**
   * Start mock server on a random port.
   */
  async start(app: App, options: ServerOptions & {https?: boolean} = {}): Promise<this> {
    const listen = [options.https === true ? 'https://*' : 'http://*'];
    const server = (this.server = new Server(app, {...options, listen, quiet: true}));
    await server.start();
    if (this.baseURL === undefined) this.baseURL = server.urls[0];
    return this;
  }

  /**
   * Stop mock server and close all connections.
   * @example
   * // Stop server at the end of a test
   * t.after(() => ua.stop());
   */
  async stop(): Promise<void> {
    await this.destroy();
    if (this.server !== undefined) return await this.server.stop();
  }
}
