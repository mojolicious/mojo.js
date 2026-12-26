import assert from 'node:assert/strict';
import test from 'node:test';
import {app} from './support/js/minimal-app/myapp.js';

test('Minimal app', async t => {
  const ua = await app.newTestUserAgent();
  t.after(() => ua.stop());

  await t.test('Home directory', async () => {
    assert.ok(app.home);
    assert.ok(await app.home.exists());
    assert.ok(await app.home.child('myapp.js').exists());
  });

  await t.test('Hello World', async () => {
    (await ua.getOk('/')).statusIs(200).headerIs('Content-Length', '11').bodyIs('Hello Mojo!');
  });
});
