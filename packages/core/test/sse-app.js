import assert from 'node:assert/strict';
import test from 'node:test';
import mojo, {mountPlugin} from '../src/core.ts';

test('SSE app', async t => {
  const app = mojo();

  if (app.mode === 'development') app.log.level = 'debug';

  app.get('/events', async ctx => {
    await ctx.writeSSE({comment: 'Keep connection alive!'});
    await ctx.writeSSE({id: 23, type: 'greeting', text: 'Hello World!'});
    await ctx.writeSSE({text: 'I ♥ Mojolicious!'});
    await ctx.writeSSE({id: 24, type: 'farewell', text: 'Goodbye\nWorld!'});
    ctx.finishSSE();
  });

  let finished = false;
  app.post('/push', async ctx => {
    const name = await ctx.req.text();
    await ctx.writeSSE();
    let i = 1;
    const timer = setInterval(() => ctx.writeSSE({id: i, text: `${name} ${i++}`}), 50);
    ctx.on('finish', () => {
      clearInterval(timer);
      finished = true;
    });
  });

  const exception = async ctx => {
    await ctx.writeSSE({text: 'Hello World!'});
    throw new Error('Intentional error');
  };
  app.get('/exception', exception);
  const mounted = mojo();
  mounted.get('/exception', exception);
  app.plugin(mountPlugin, {app: mounted, path: '/mount'});

  const ua = await app.newTestUserAgent();
  t.after(() => ua.stop());

  await t.test('Events', async () => {
    (await ua.getSSEOk('/events')).statusIs(200).typeIs('text/event-stream');
    (await ua.sseOk()).sseIdIs('23').sseTypeIs('greeting').sseTextIs('Hello World!');
    (await ua.sseOk()).sseIdIs(null).sseTypeIs('message').sseTextIs('I ♥ Mojolicious!');
    (await ua.sseOk())
      .sseIdIs('24')
      .sseIdIsnt('23')
      .sseTypeIs('farewell')
      .sseTypeIsnt('message')
      .sseTextIs('Goodbye\nWorld!')
      .sseTextIsnt('Hello World!')
      .sseTextLike(/Goodbye/)
      .sseTextUnlike(/Hello/);
    await ua.sseFinishedOk();
  });

  await t.test('Close connection', async () => {
    (await ua.postSSEOk('/push', {body: 'push'})).statusIs(200).typeIs('text/event-stream');
    (await ua.sseOk()).sseIdIs('1').sseTextIs('push 1');
    (await ua.sseOk()).sseIdIs('2').sseTextIs('push 2');
    await ua.sseFinishOk();
    while (finished === false) await new Promise(resolve => setTimeout(resolve, 10));
    assert.equal(finished, true);
  });

  await t.test('Exception', async () => {
    for (const path of ['/exception', '/mount/exception']) {
      const logs = app.log.capture('error');
      try {
        (await ua.getSSEOk(path)).statusIs(200);
        (await ua.sseOk()).sseTextIs('Hello World!');
        await ua.sseFinishedOk();
      } finally {
        logs.stop();
      }
      assert.match(logs.toString(), /Intentional error/);
    }
  });

  await t.test('User-agent', async () => {
    const res = await ua.get('/events');
    const events = [];
    for await (const event of res.sse()) events.push(event);
    assert.deepEqual(events, [
      {id: '23', type: 'greeting', text: 'Hello World!'},
      {id: null, type: 'message', text: 'I ♥ Mojolicious!'},
      {id: '24', type: 'farewell', text: 'Goodbye\nWorld!'}
    ]);
  });
});
