import assert from 'node:assert/strict';
import test from 'node:test';
import mojo from '../src/core.ts';
import {sleep} from '../src/util.ts';
import DOM from '@mojojs/dom';
import Path from '@mojojs/path';

// The server may log an exception after the client has already seen the connection close, and the log file is created
// asynchronously
async function waitForLog(file, regex) {
  while ((await file.exists()) === false || regex.test(await file.readFile('utf8')) === false) await sleep(10);
  return true;
}

test('Exception app', async t => {
  await t.test('Development', async t => {
    const app = mojo();

    app.log.level = 'debug';

    app.get('/', ctx => ctx.render({text: 'Hello World!'}));

    app.any('/exception', () => {
      throw new Error('Test exception');
    });

    app.any('/async/exception', async () => {
      function myAsyncFunction() {
        return new Promise(() => {
          console.warn('throw');
          throw `Uh-oh!`;
        });
      }

      await myAsyncFunction();
    });

    const ua = await app.newTestUserAgent();
    t.after(() => ua.stop());

    await t.test('Mode', async () => {
      assert.equal(app.mode, 'development');
      assert.equal(app.log.level, 'debug');
      (await ua.getOk('/')).statusIs(200).bodyIs('Hello World!');
    });

    await t.test('Not found', async () => {
      app.exceptionFormat = 'html';
      (await ua.getOk('/does_not_exist'))
        .statusIs(404)
        .typeIs('text/html; charset=utf-8')
        .bodyLike(/This application is in.*development.*mode/)
        .bodyUnlike(/no-raptor\.png/);

      app.exceptionFormat = 'txt';
      (await ua.getOk('/does_not_exist')).statusIs(404).typeIs('text/plain; charset=utf-8').bodyIs('Not Found');

      app.exceptionFormat = 'json';
      (await ua.getOk('/does_not_exist'))
        .statusIs(404)
        .typeIs('application/json; charset=utf-8')
        .jsonIs({error: {message: 'Not Found'}});
      app.exceptionFormat = 'txt';
    });

    await t.test('Exception', async () => {
      const dir = await Path.tempDir();
      const file = dir.child('development.log');
      app.log.destination = file.createWriteStream();

      app.exceptionFormat = 'html';
      (await ua.getOk('/exception'))
        .statusIs(500)
        .typeIs('text/html; charset=utf-8')
        .bodyLike(/This application is in.*development.*mode/)
        .bodyUnlike(/\/static\/mojo\/failraptor\.png/);

      app.exceptionFormat = 'txt';
      (await ua.getOk('/exception'))
        .statusIs(500)
        .typeIs('text/plain; charset=utf-8')
        .bodyLike(/Test exception/);

      app.exceptionFormat = 'json';
      (await ua.getOk('/exception'))
        .statusIs(500)
        .typeIs('application/json; charset=utf-8')
        .bodyLike(/Test exception/);
      app.exceptionFormat = 'txt';

      assert.equal(app.log.history[0].level, 'error');
      assert.match(app.log.history[0].msg, /Error: Test exception/);
      assert.equal(app.log.history[1].level, 'error');
      assert.match(app.log.history[1].msg, /Error: Test exception/);
      assert.equal(app.log.history[2].level, 'error');
      assert.match(app.log.history[2].msg, /Error: Test exception/);
      assert.deepEqual(app.log.history[3], undefined);
      assert.ok(await waitForLog(file, /Error: Test exception/));
    });
  });

  await t.test('Development pages', async t => {
    const app = mojo({mode: 'development'});
    app.log.level = 'fatal';
    app.router.addType('num', /\d+/);

    app.any('/user/<name:num>', ctx => ctx.render({text: 'User'}));
    for (let i = 1; i <= 9; i++) app.get(`/route${i}`);
    app.get('/regex/:foo', {foo: /[^<]+/});
    app.any('/parent').get('/:child').name('nested');

    app.get('/frames/:num', ctx => {
      const error = new Error('<Frames>');
      const frames = Array.from({length: ctx.stash.num}, (_, i) => `    at foo${i} (file:///tmp/foo.js:23:${i})`);
      error.stack = ['Error: <Frames>', ...frames, '    at /tmp/bar.js:1:2'].join('\n');
      throw error;
    });

    app.post('/consumed', async ctx => {
      await ctx.req.buffer();
      throw new Error('Consumed');
    });

    const ua = await app.newTestUserAgent();
    t.after(() => ua.stop());
    app.exceptionFormat = 'html';

    await t.test('Few routes', async () => {
      (await ua.getOk('/does_not_exist?foo=bar'))
        .statusIs(404)
        .elementExists('script[src^="/static/mojo/mojo.js?v="][type=module]')
        .elementExists('link[href^="/static/mojo/mojo.css?v="]')
        .textLike('title', /^Page Not Found \(development mode\)$/)
        .textLike('.failed-request', /^No route could generate a response for GET \/does_not_exist$/)
        .textLike('.route-placeholder', /^<name:num>$/)
        .textLike('#routes pre.empty', /^\*$/)
        .elementExists('.badge.name-generated')
        .elementExists('[data-depth="1"][data-route="/parent/:child GET nested"] .name-custom')
        .textLike('[data-route^="/regex"] .route-regex', /\[\^<\]\+/)
        .elementExists('.route-filter')
        .elementExistsNot('#more-routes')
        .textLike('#headers .mojo-bar', /^Headers$/)
        .textLike('#more .mojo-bar', /^Application$/)
        .elementExists('#infos.collapse tr')
        .elementExists('button[data-bs-target="#infos"]')
        .textLike('#request code.language-javascript', /foo: 'bar'/)
        .textLike('#request code.nohighlight.empty', /^{}$/)
        .textLike('#infos .key', /^View paths$/)
        .bodyUnlike(/exception: null/)
        .bodyLike(/<pre>\/does_not_exist\?foo=bar<\/pre>/)
        .headerExistsNot('Set-Cookie');
      assert.equal(new DOM(ua.body.toString()).find('.route-list > table tr[data-route]').length, 15);
    });

    await t.test('Many routes', async () => {
      app.websocket('/socket').name('socket');
      (await ua.getOk('/does_not_exist'))
        .statusIs(404)
        .textLike('#more-routes [data-route="/socket WebSocket socket"] .value pre', /^WebSocket$/)
        .textLike('button[data-bs-target="#more-routes"] .tap-more', /^Show 1 more$/)
        .textLike('button[data-bs-target="#more-routes"] .tap-less', /^Show less$/);
      assert.equal(new DOM(ua.body.toString()).find('.route-list > table tr[data-route]').length, 15);
    });

    await t.test('Stack trace', async () => {
      (await ua.getOk('/frames/0'))
        .statusIs(500)
        .textLike('#error', /^Error: <Frames>$/)
        .textLike('.frame-name', /^<anonymous>$/)
        .textLike('.frame-file', /^\/tmp\/bar\.js$/)
        .textLike('.frame-file span', /^:1:2$/)
        .elementExistsNot('#frames');
      (await ua.getOk('/frames/6'))
        .statusIs(500)
        .textLike('.frame-name', /^foo0$/)
        .textLike('.frame-file', /^\/tmp\/foo\.js$/)
        .textLike('.frame-file span', /^:23:0$/)
        .textLike('button[data-bs-target="#frames"] .tap-more', /^Show 2 more$/);
      const html = new DOM(ua.body.toString());
      assert.equal(html.find('.mojo-frames > table tr').length, 5);
      assert.equal(html.find('#frames tr').length, 2);
    });

    await t.test('Request body already consumed', async () => {
      (await ua.postOk('/consumed', {form: {foo: 'bar'}}))
        .statusIs(500)
        .textLike('#error', /^Error: Consumed$/)
        .bodyLike(/Request body has already been consumed/);
    });

    await t.test('Log', async () => {
      const {level} = app.log;
      app.log.level = 'error';
      app.log.destination = (await Path.tempDir()).child('development.log').createWriteStream();
      (await ua.getOk('/frames/1')).statusIs(500).textLike('.mojo-terminal .mojo-log-error', /Error: <Frames>/);
      app.log.level = level;
    });

    await t.test('Theme', async () => {
      const page = async theme => await ua.getOk('/does_not_exist', {headers: {Cookie: `mojo_theme=${theme}`}});
      (await ua.getOk('/does_not_exist')).elementExists('html[data-bs-theme=light] .theme-toggle[aria-checked=false]');
      (await page('dark')).elementExists('html[data-bs-theme=dark] .theme-toggle[aria-checked=true]');
      (await page('unknown')).elementExists('html[data-bs-theme=light]');
    });
  });

  await t.test('Development (custom views)', async t => {
    const app = mojo();

    app.log.level = 'debug';
    app.renderer.viewPaths.push(Path.currentFile().sibling('support', 'js', 'exception-app', 'views').toString());

    app.any('/exception', () => {
      throw new Error('Another test exception');
    });

    const ua = await app.newTestUserAgent();
    t.after(() => ua.stop());

    await t.test('Not found', async () => {
      app.exceptionFormat = 'html';
      (await ua.getOk('/does_not_exist'))
        .statusIs(404)
        .typeIs('text/html; charset=utf-8')
        .bodyLike(/Custom not found/);

      app.exceptionFormat = 'txt';
      (await ua.getOk('/does_not_exist')).statusIs(404).typeIs('text/plain; charset=utf-8').bodyIs('Not Found');
    });

    await t.test('Exception', async () => {
      const dir = await Path.tempDir();
      const file = dir.child('development.log');
      app.log.destination = file.createWriteStream();

      app.exceptionFormat = 'html';
      (await ua.getOk('/exception'))
        .statusIs(500)
        .typeIs('text/html; charset=utf-8')
        .bodyLike(/Custom exception: Error: Another test exception/);

      app.exceptionFormat = 'txt';
      (await ua.getOk('/exception'))
        .statusIs(500)
        .typeIs('text/plain; charset=utf-8')
        .bodyLike(/Error: Another test exception/);

      assert.equal(app.log.history[0].level, 'error');
      assert.match(app.log.history[0].msg, /Error: Another test exception/);
      assert.equal(app.log.history[1].level, 'error');
      assert.match(app.log.history[1].msg, /Error: Another test exception/);
      assert.deepEqual(app.log.history[2], undefined);
      assert.ok(await waitForLog(file, /Error: Another test exception/));
    });
  });

  await t.test('Production', async t => {
    process.env.NODE_ENV = 'production';
    const app = mojo();

    app.get('/', ctx => ctx.render({text: 'Hello World!'}));

    app.any('/exception', () => {
      throw new Error('Test exception');
    });

    const ua = await app.newTestUserAgent();
    t.after(() => ua.stop());

    await t.test('Mode', async () => {
      assert.equal(app.mode, 'production');
      assert.equal(app.log.level, 'info');
      (await ua.getOk('/')).statusIs(200).bodyIs('Hello World!');
    });

    await t.test('Not found', async () => {
      app.exceptionFormat = 'html';
      (await ua.getOk('/does_not_exist'))
        .statusIs(404)
        .bodyUnlike(/This application is in.*development.*mode/)
        .bodyLike(/no-raptor\.png/);

      app.exceptionFormat = 'txt';
      (await ua.getOk('/does_not_exist')).statusIs(404).typeIs('text/plain; charset=utf-8').bodyIs('Not Found');

      app.exceptionFormat = 'json';
      (await ua.getOk('/does_not_exist'))
        .statusIs(404)
        .typeIs('application/json; charset=utf-8')
        .jsonIs({error: {message: 'Not Found'}});
      app.exceptionFormat = 'txt';
    });

    await t.test('Exception', async () => {
      const dir = await Path.tempDir();
      const file = dir.child('production.log');
      app.log.destination = file.createWriteStream();

      app.exceptionFormat = 'html';
      (await ua.getOk('/exception'))
        .statusIs(500)
        .typeIs('text/html; charset=utf-8')
        .bodyUnlike(/This application is in.*development.*mode/)
        .bodyLike(/failraptor\.png/);

      app.exceptionFormat = 'txt';
      (await ua.getOk('/exception')).statusIs(500).typeIs('text/plain; charset=utf-8').bodyIs('Internal Server Error');

      app.exceptionFormat = 'json';
      (await ua.getOk('/exception'))
        .statusIs(500)
        .typeIs('application/json; charset=utf-8')
        .jsonIs({error: {message: 'Internal Server Error'}});
      app.exceptionFormat = 'txt';

      assert.deepEqual(app.log.history, []);
      assert.ok(await waitForLog(file, /Error: Test exception/));
    });
  });

  await t.test('Production (custom views)', async t => {
    process.env.NODE_ENV = 'production';
    const app = mojo();
    app.renderer.viewPaths.push(Path.currentFile().sibling('support', 'js', 'exception-app', 'views').toString());

    app.any('/exception', () => {
      throw new Error('Another test exception');
    });

    const ua = await app.newTestUserAgent();
    t.after(() => ua.stop());

    await t.test('Not found', async () => {
      app.exceptionFormat = 'html';
      (await ua.getOk('/does_not_exist'))
        .statusIs(404)
        .typeIs('text/html; charset=utf-8')
        .bodyLike(/Production not found/);

      app.exceptionFormat = 'txt';
      (await ua.getOk('/does_not_exist')).statusIs(404).typeIs('text/plain; charset=utf-8').bodyIs('Not Found');
    });

    await t.test('Exception', async () => {
      const dir = await Path.tempDir();
      const file = dir.child('production.log');
      app.log.destination = file.createWriteStream();

      app.exceptionFormat = 'html';
      (await ua.getOk('/exception'))
        .statusIs(500)
        .typeIs('text/html; charset=utf-8')
        .bodyLike(/Production exception/);

      app.exceptionFormat = 'txt';
      (await ua.getOk('/exception')).statusIs(500).typeIs('text/plain; charset=utf-8').bodyIs('Internal Server Error');

      assert.deepEqual(app.log.history, []);
      assert.ok(await waitForLog(file, /Error: Another test exception/));
    });
  });

  await t.test('WebSocket', async t => {
    const app = mojo();

    app.log.level = 'debug';

    app.websocket('/ws/exception/before/sync').to(() => {
      throw new Error('Sync WebSocket test exception before');
    });

    app.websocket('/ws/exception/before/async').to(async () => {
      throw new Error('Async WebSocket test exception before');
    });

    app.websocket('/ws/exception/before/accepted').to(ctx => {
      ctx.plain(() => {});
      throw new Error('Accepted WebSocket test exception before');
    });

    app.websocket('/ws/exception/after/async').to(ctx => {
      ctx.plain(async () => {
        throw new Error('Async WebSocket test exception after');
      });
    });

    app.websocket('/ws/exception/after/sync').to(ctx => {
      ctx.on('connection', () => {
        throw new Error('Sync WebSocket test exception after');
      });
    });

    app.websocket('/ws/exception/iterator').to(ctx => {
      ctx.plain(async ws => {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        for await (const message of ws) {
          throw new Error('WebSocket iterator test exception');
        }
      });
    });

    app.websocket('/ws/exception/accept').to(async ctx => {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      for await (const message of await ctx.accept()) {
        throw new Error('WebSocket accept test exception');
      }
    });

    app.websocket('/ws/exception/accept/event').to(async ctx => {
      const ws = await ctx.accept();
      ws.on('message', () => {
        throw new Error('WebSocket accept event test exception');
      });
    });

    app.websocket('/ws/exception/event').to(ctx => {
      ctx.on('connection', ws => {
        ws.on('message', () => {
          throw new Error('WebSocket event test exception');
        });
      });
    });

    app.websocket('/ws/exception/ping').to(ctx => {
      ctx.on('connection', ws => {
        ws.on('ping', () => {
          throw new Error('WebSocket ping test exception');
        });
      });
    });

    app.websocket('/ws/exception/pong').to(ctx => {
      ctx.on('connection', ws => {
        ws.on('pong', () => {
          throw new Error('WebSocket pong test exception');
        });
        ws.ping('test');
      });
    });

    app.websocket('/ws/exception/close').to(ctx => {
      ctx.on('connection', ws => {
        ws.on('close', () => {
          throw new Error('WebSocket close test exception');
        });
      });
    });

    const ua = await app.newTestUserAgent();
    t.after(() => ua.stop());

    await t.test('WebSocket exception (during handshake and sync)', async () => {
      const dir = await Path.tempDir();
      const file = dir.child('websocket1a.log');
      app.log.destination = file.createWriteStream();

      let result;
      try {
        await ua.websocket('/ws/exception/before/sync');
      } catch (error) {
        result = error;
      }

      assert.equal(result.code, 'ECONNRESET');
      assert.ok(await waitForLog(file, /Error: Sync WebSocket test exception before/));
    });

    await t.test('WebSocket exception (during handshake and async)', async () => {
      const dir = await Path.tempDir();
      const file = dir.child('websocket1b.log');
      app.log.destination = file.createWriteStream();

      let result;
      try {
        await ua.websocket('/ws/exception/before/async');
      } catch (error) {
        result = error;
      }

      assert.equal(result.code, 'ECONNRESET');
      assert.ok(await waitForLog(file, /Error: Async WebSocket test exception before/));
    });

    await t.test('WebSocket exception (during handshake and already accepted)', async () => {
      const dir = await Path.tempDir();
      const file = dir.child('websocket1c.log');
      app.log.destination = file.createWriteStream();

      await assert.rejects(ua.websocket('/ws/exception/before/accepted'), {code: 'ECONNRESET'});
      assert.ok(await waitForLog(file, /Error: Accepted WebSocket test exception before/));
    });

    await t.test('WebSocket exception (after handshake and async)', async () => {
      const dir = await Path.tempDir();
      const file = dir.child('websocket2a.log');
      app.log.destination = file.createWriteStream();

      const ws = await ua.websocket('/ws/exception/after/async');
      const code = await new Promise(resolve => ws.on('close', resolve));

      assert.equal(code, 1011);
      assert.ok(await waitForLog(file, /Error: Async WebSocket test exception after/));
    });

    await t.test('WebSocket exception (after handshake and sync)', async () => {
      const dir = await Path.tempDir();
      const file = dir.child('websocket2b.log');
      app.log.destination = file.createWriteStream();

      const ws = await ua.websocket('/ws/exception/after/sync');
      const code = await new Promise(resolve => ws.on('close', resolve));

      assert.equal(code, 1011);
      assert.ok(await waitForLog(file, /Error: Sync WebSocket test exception after/));
    });

    await t.test('WebSocket exception (iterator)', async () => {
      const dir = await Path.tempDir();
      const file = dir.child('websocket3a.log');
      app.log.destination = file.createWriteStream();

      const ws = await ua.websocket('/ws/exception/iterator');
      await ws.send('test');
      const code = await new Promise(resolve => ws.on('close', resolve));

      assert.equal(code, 1011);
      assert.ok(await waitForLog(file, /Error: WebSocket iterator test exception/));
    });

    await t.test('WebSocket exception (accepted by the action)', async () => {
      for (const [path, message] of [
        ['/ws/exception/accept', 'WebSocket accept test exception'],
        ['/ws/exception/accept/event', 'WebSocket accept event test exception']
      ]) {
        const logs = app.log.capture('error');
        const ws = await ua.websocket(path);
        await ws.send('test');
        const code = await new Promise(resolve => ws.on('close', resolve));
        logs.stop();

        assert.equal(code, 1011);
        assert.equal(logs.length, 1);
        assert.ok(logs.toString().includes(`Error: ${message}`));
      }
    });

    await t.test('WebSocket exception (events)', async () => {
      const dir = await Path.tempDir();
      const file = dir.child('websocket3b.log');
      app.log.destination = file.createWriteStream();

      const ws = await ua.websocket('/ws/exception/event');
      await ws.send('test');
      const code = await new Promise(resolve => ws.on('close', resolve));

      assert.equal(code, 1011);
      assert.ok(await waitForLog(file, /Error: WebSocket event test exception/));
    });

    await t.test('WebSocket exception (ping)', async () => {
      const dir = await Path.tempDir();
      const file = dir.child('websocket3c.log');
      app.log.destination = file.createWriteStream();

      const ws = await ua.websocket('/ws/exception/ping');
      await ws.ping('test');
      const code = await new Promise(resolve => ws.on('close', resolve));

      assert.equal(code, 1011);
      assert.ok(await waitForLog(file, /Error: WebSocket ping test exception/));
    });

    await t.test('WebSocket exception (pong)', async () => {
      const dir = await Path.tempDir();
      const file = dir.child('websocket3d.log');
      app.log.destination = file.createWriteStream();

      const ws = await ua.websocket('/ws/exception/pong');
      const code = await new Promise(resolve => ws.on('close', resolve));

      assert.equal(code, 1011);
      assert.ok(await waitForLog(file, /Error: WebSocket pong test exception/));
    });

    await t.test('WebSocket exception (close)', async () => {
      const dir = await Path.tempDir();
      const file = dir.child('websocket3e.log');
      app.log.destination = file.createWriteStream();

      const ws = await ua.websocket('/ws/exception/close');
      ws.close(1000);
      const code = await new Promise(resolve => ws.on('close', resolve));

      assert.equal(code, 1000);
      assert.ok(await waitForLog(file, /Error: WebSocket close test exception/));
    });
  });

  await t.test('Async string exception', async t => {
    const app = mojo({mode: 'development'});

    const dir = await Path.tempDir();
    const file = dir.child('development.log');
    app.log.destination = file.createWriteStream();
    app.log.level = 'warn';

    app.any('/async/exception', async () => {
      function myAsyncFunction() {
        return new Promise(() => {
          throw 'Just a string!';
        });
      }

      await myAsyncFunction();
    });

    const ua = await app.newTestUserAgent();
    t.after(() => ua.stop());

    app.exceptionFormat = 'txt';
    (await ua.getOk('/async/exception'))
      .statusIs(500)
      .typeIs('text/plain; charset=utf-8')
      .bodyLike(/Just a string!/);

    app.exceptionFormat = 'html';
    (await ua.getOk('/async/exception'))
      .statusIs(500)
      .typeIs('text/html; charset=utf-8')
      .bodyLike(/Just a string!/);

    assert.equal(app.log.history[0].level, 'error');
    assert.match(app.log.history[0].msg, /Error: Just a string!/);
    assert.equal(app.log.history[0].level, 'error');
    assert.match(app.log.history[0].msg, /Error: Just a string!/);
    assert.deepEqual(app.log.history[2], undefined);
  });

  await t.test('Bad controller exceptions', async t => {
    const app = mojo({mode: 'development'});
    app.router.controllers['bar'] = null;
    app.router.controllers['baz'] = class {};

    app.any('/missing/controller').to('foo#one');
    app.any('/no/default/export').to('bar#two');
    app.any('/missing/action').to('baz#three');

    const ua = await app.newTestUserAgent();
    t.after(() => ua.stop());

    const logs = app.log.capture('trace');
    (await ua.getOk('/missing/controller'))
      .statusIs(500)
      .typeIs('text/plain; charset=utf-8')
      .bodyLike(/Controller "foo" does not exist/);
    logs.stop();
    assert.match(logs.toString(), /Controller "foo" does not exist/);

    const logs2 = app.log.capture('trace');
    (await ua.getOk('/no/default/export'))
      .statusIs(500)
      .typeIs('text/plain; charset=utf-8')
      .bodyLike(/Controller "bar" does not have a default export/);
    logs2.stop();
    assert.match(logs2.toString(), /Controller "bar" does not have a default export/);

    const logs3 = app.log.capture('trace');
    (await ua.getOk('/missing/action'))
      .statusIs(500)
      .typeIs('text/plain; charset=utf-8')
      .bodyLike(/Action "three" does not exist/);
    logs3.stop();
    assert.match(logs3.toString(), /Action "three" does not exist/);
  });
});
