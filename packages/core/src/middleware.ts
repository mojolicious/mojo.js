import type {MojoContext, MojoMiddleware} from './types.ts';
import type {ServerResponse} from 'node:http';
import {Headers} from './headers.ts';
import {HTTPError} from './util.ts';

/**
 * Run Connect/Express style middleware, returns `true` if it sent a response and `false` if it called `next()`.
 */
export async function runMiddleware(ctx: MojoContext, fn: MojoMiddleware): Promise<boolean> {
  const {req, res} = ctx.backend;
  // Skipping it could disable things like authentication
  if (res === undefined) throw new Error(`Middleware is not supported by the "${ctx.backend.name}" backend`);

  // Middleware only knows about the headers of the raw response, so they need to be kept in sync
  const {headers} = ctx.res;
  for (const name of Object.keys(headers.toObject())) {
    res.setHeader(name, headers.getAll(name));
  }

  const isSent = await new Promise<boolean>((resolve, reject) => {
    const onClose = () => resolve(true);
    res.once('close', onClose);

    const next = (error?: any) => {
      res.off('close', onClose);
      if (error) reject(clientError(error));
      else resolve(false);
    };

    const run = async () => fn(req, res, next);
    run().catch(error => reject(clientError(error)));
  });

  if (isSent === false) ctx.res.headers = new Headers(rawHeaders(res));
  return isSent;
}

// Middleware uses errors with a "status" property to reject requests
function clientError(error: any): any {
  const status = error?.status;
  return status >= 400 && status < 500 ? new HTTPError(status, error.message) : error;
}

function rawHeaders(res: ServerResponse): string[] {
  const headers: string[] = [];
  for (const name of res.getHeaderNames()) {
    for (const value of [res.getHeader(name)].flat()) {
      headers.push(name, String(value));
    }
  }
  return headers;
}
