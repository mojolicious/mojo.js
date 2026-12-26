import assert from 'node:assert/strict';
import test from 'node:test';
import UserAgent from '../src/node.ts';
import mojo, {Server} from '@mojojs/core';

test('UserAgent (node TLS)', async t => {
  const app = mojo();

  if (app.mode === 'development') app.log.level = 'debug';

  app.get('/', ctx => ctx.render({text: `HTTPS: ${ctx.req.isSecure}`}));

  const server = new Server(app, {listen: [`https://127.0.0.1`], quiet: true});
  await server.start();

  await t.test('HTTPS (self signed cert is accepted in insecure mode)', async () => {
    const ua = new UserAgent({baseURL: server.urls[0], insecure: true});
    const res = await ua.get('/');
    assert.equal(res.statusCode, 200);
    assert.equal(await res.text(), 'HTTPS: true');
  });

  await t.test('HTTPS (self signed cert is rejected by default)', async () => {
    const ua = new UserAgent({baseURL: server.urls[0]});
    let result;
    try {
      await ua.get('/');
    } catch (error) {
      result = error;
    }
    assert.equal(result.cause.code, 'DEPTH_ZERO_SELF_SIGNED_CERT');
  });

  await server.stop();
});
