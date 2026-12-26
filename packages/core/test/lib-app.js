import assert from 'node:assert/strict';
import test from 'node:test';
import {app as distApp} from './support/js/lib-app/dist/index.js';
import {app} from './support/js/lib-app/index.js';
import {app as libApp} from './support/js/lib-app/lib/index.js';
import {app as srcApp} from './support/js/lib-app/src/index.js';
import Path from '@mojojs/path';

test('Lib app', async t => {
  const ua = await app.newTestUserAgent();
  t.after(() => ua.stop());
  const distAgent = await distApp.newTestUserAgent();
  t.after(() => distAgent.stop());
  const libAgent = await libApp.newTestUserAgent();
  t.after(() => libAgent.stop());
  const srcAgent = await srcApp.newTestUserAgent();
  t.after(() => srcAgent.stop());

  const home = Path.currentFile().sibling('support', 'js', 'lib-app');

  await t.test('none', async () => {
    assert.equal(app.home.toString(), home.toString());
    assert.equal(app.cli.commandPaths[1], home.child('cli').toString());
    assert.equal(app.router.controllerPaths[0], home.child('controllers').toString());
    assert.equal(app.static.publicPaths[1], home.child('public').toString());
    assert.equal(app.renderer.viewPaths[1], home.child('views').toString());

    (await ua.getOk('/')).statusIs(200).headerExists('Content-Length').bodyIs('none');
  });

  await t.test('dist', async () => {
    assert.equal(distApp.home.toString(), home.toString());
    assert.equal(distApp.cli.commandPaths[1], home.child('dist', 'cli').toString());
    assert.equal(distApp.router.controllerPaths[0], home.child('dist', 'controllers').toString());
    assert.equal(distApp.static.publicPaths[1], home.child('public').toString());
    assert.equal(distApp.renderer.viewPaths[1], home.child('views').toString());

    (await distAgent.getOk('/')).statusIs(200).headerExists('Content-Length').bodyIs('dist');
  });

  await t.test('lib', async () => {
    assert.equal(libApp.home.toString(), home.toString());
    assert.equal(libApp.cli.commandPaths[1], home.child('lib', 'cli').toString());
    assert.equal(libApp.router.controllerPaths[0], home.child('lib', 'controllers').toString());
    assert.equal(libApp.static.publicPaths[1], home.child('public').toString());
    assert.equal(libApp.renderer.viewPaths[1], home.child('views').toString());

    (await libAgent.getOk('/')).statusIs(200).headerExists('Content-Length').bodyIs('lib');
  });

  await t.test('src', async () => {
    assert.equal(srcApp.home.toString(), home.toString());
    assert.equal(srcApp.cli.commandPaths[1], home.child('src', 'cli').toString());
    assert.equal(srcApp.router.controllerPaths[0], home.child('src', 'controllers').toString());
    assert.equal(srcApp.static.publicPaths[1], home.child('public').toString());
    assert.equal(srcApp.renderer.viewPaths[1], home.child('views').toString());

    (await srcAgent.getOk('/')).statusIs(200).headerExists('Content-Length').bodyIs('src');
  });
});
