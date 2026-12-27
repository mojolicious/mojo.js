/*!
 * mojo.js
 * Copyright (C) 2021-2024 Sebastian Riedel
 * MIT Licensed
 */
import type {AppOptions} from './types.ts';
import {App} from './app.ts';
import Path from '@mojojs/path';

/**
 * Version of mojo.js.
 * @example
 * console.log(`mojo.js ${version}`);
 */
export const version = JSON.parse(
  Path.currentFile().dirname().sibling('package.json').readFileSync().toString()
).version;

/**
 * Create a new mojo.js application, with the directory of the calling module as home directory. For modules in a
 * `dist`, `lib` or `src` directory without a `package.json` file, its parent directory will be used instead.
 * @example
 * import mojo from '@mojojs/core';
 *
 * const app = mojo();
 *
 * app.get('/', async ctx => {
 *   await ctx.render({text: 'I ♥ Mojo!'});
 * });
 *
 * app.start();
 */
export default function mojo(options?: AppOptions): App {
  const app = new App(options);

  const caller = (app.home = Path.callerFile().dirname());
  const uplevel = caller.dirname();
  const callerExists = caller.child('package.json').existsSync();
  const uplevelExists = uplevel.child('package.json').existsSync();
  const dirName = caller.basename();

  // App in dist/lib/src and "package.json" in parent directory (but not in app directory)
  if (callerExists === false && uplevelExists === true && ['dist', 'lib', 'src'].includes(dirName)) {
    app.home = uplevel;
  }

  app.cli.commandPaths.push(caller.child('cli').toString());
  app.router.controllerPaths.push(caller.child('controllers').toString());
  app.static.publicPaths.push(app.home.child('public').toString());
  app.renderer.viewPaths.push(app.home.child('views').toString());

  return app;
}

// "Professor: These old Doomsday devices are dangerously unstable. I'll rest easier not knowing where they are."
export {default as jsonConfigPlugin} from './plugins/json-config.ts';
export {default as yamlConfigPlugin} from './plugins/yaml-config.ts';
export {default as mountPlugin} from './plugins/mount.ts';
export {CGI} from './cgi.ts';
export {Logger} from './logger.ts';
export {Server} from './server.ts';
export {Session} from './session.ts';
export {buildEvent, parseEvent} from './sse.ts';
export {CookieJar} from './user-agent/cookie-jar.ts';
export {TestUserAgent} from './user-agent/test.ts';
export {UserAgent} from './user-agent.ts';
export * as util from './util.ts';

export type {
  JSONValue,
  MojoAction,
  MojoApp,
  MojoContext,
  MojoMiddleware,
  MojoModels,
  MojoRenderOptions,
  MojoRoute,
  MojoTags,
  MojoURLOptions,
  SSEEvent
} from './types.ts';
