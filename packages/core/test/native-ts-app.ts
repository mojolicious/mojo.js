import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import mojo, {UserAgent} from '../src/core.ts';

test('App', async t => {
  const app = mojo();

  app.log.level = 'fatal';

  // GET /
  app.get('/', ctx => ctx.render({text: 'Hello Mojo!'}));

  // Not "await using", because Node.js 22 does not support it yet, but that is what it calls
  const ua = await app.newTestUserAgent();

  await t.test('Hello World', async () => {
    (await ua.getOk('/')).statusIs(200).headerIs('Content-Length', '11').bodyIs('Hello Mojo!');
  });

  await t.test('Hello World (user-agent cleanup)', async () => {
    const keepAlive = new http.Agent({keepAlive: true});
    const ua2 = new UserAgent({baseURL: ua.server?.urls[0]});

    const res = await ua2.get('/', {agent: keepAlive});
    assert.equal(res.statusCode, 200);
    assert.equal(res.get('Connection'), 'keep-alive');
    assert.equal(await res.text(), 'Hello Mojo!');
    await ua2[Symbol.asyncDispose]();
  });

  await ua[Symbol.asyncDispose]();
});
