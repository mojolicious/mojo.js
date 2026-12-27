import type {MojoApp, MojoContext, MojoMiddleware, MojoRoute, ConfigOptions} from '../types.ts';
import {runMiddleware} from '../middleware.ts';
import {decodeURIComponentSafe, escapePath} from '../util.ts';

interface MountOptions extends ConfigOptions {
  app: MojoApp | MojoMiddleware;
  host?: RegExp;
  path?: string;
}

/**
 * Mount another mojo.js application, or an Express application and other Node.js request handlers. Returns the route
 * for the application. Note that support for anything but mojo.js applications is EXPERIMENTAL and might change without
 * warning!
 * @example
 * // Mount application under "/prefix"
 * app.plugin(mountPlugin, {app: myOtherApp, path: '/prefix'});
 *
 * // Mount application for a specific host
 * app.plugin(mountPlugin, {app: myOtherApp, host: /mojolicious\.org$/});
 */
export default function mountPlugin(app: MojoApp, options: MountOptions): MojoRoute {
  const mountApp = options.app;
  const action = typeof mountApp === 'function' ? mountMiddleware(mountApp) : mountMojo(app, mountApp);

  const path = options.path ?? '/';
  const route = app.any(`${path}/*mountPath`, action).to({mountPath: ''});

  const host = options.host;
  if (host !== undefined) route.requires('host', host);

  return route;
}

function mountMiddleware(fn: MojoMiddleware) {
  return async (ctx: MojoContext) => {
    if (ctx.isWebSocket === true) return;

    // The raw URL is still encoded, so the prefix can only be found by counting slashes (the router decodes "%2F" too)
    const {req} = ctx.backend;
    const originalURL = ctx.req.url ?? '';
    const [rawPath] = originalURL.split(/[?#]/, 1);
    const prefix = removeMountPath(decodeURIComponentSafe(rawPath) ?? rawPath, ctx.stash.mountPath);
    const slashes = [...rawPath.matchAll(/\/|%2F/gi)];
    const slash = slashes[prefix.split('/').length - 1];
    const end = slash?.index ?? rawPath.length;
    const start = end + (slash?.[0].length ?? 0);

    // Same properties as in Express
    req.originalUrl = originalURL;
    req.baseUrl = rawPath.slice(0, end);
    req.url = `/${originalURL.slice(start)}`;

    if ((await runMiddleware(ctx, fn)) === false) await ctx.notFound();
  };
}

function mountMojo(app: MojoApp, mountApp: MojoApp) {
  mountApp.secrets = app.secrets;
  mountApp.log = app.log;
  mountApp.mode = app.mode;
  app.addAppHook('app:warmup', () => {
    // The mode might have changed if this application has been mounted as well
    mountApp.mode = app.mode;
    return mountApp.warmup();
  });
  app.addAppHook('app:start', () => mountApp.hooks.serverStart(mountApp));
  app.addAppHook('app:stop', () => mountApp.hooks.serverStop(mountApp));

  return async (ctx: MojoContext) => {
    const {backend, req, res, stash} = ctx;

    const originalBasePath = req.basePath;
    const originalPath = req.path;
    req.path = '/' + stash.mountPath;
    req.basePath = originalBasePath + escapePath(removeMountPath(originalPath, stash.mountPath), {slash: true});

    const mountContext = mountApp.newContext(req, res, backend);
    mountContext.exceptionFormat = ctx.exceptionFormat;
    Object.assign(mountContext.stash, stash);

    try {
      await mountApp.handleRequest(mountContext);

      // WebSockets require the contexts to be linked
      if (mountContext.isAccepted === true) {
        await res.upgrade();
        ctx.jsonMode = mountContext.jsonMode;
        ctx.on('connection', ws => mountContext.handleUpgrade(ws));
      }
    } finally {
      req.basePath = originalBasePath;
      req.path = originalPath;
      res.bindContext(ctx);
    }
  };
}

// The slash before the mount path is optional if there is nothing after it
function removeMountPath(path: string, mountPath: string): string {
  return path.slice(0, path.length - mountPath.length).replace(/\/$/, '');
}
