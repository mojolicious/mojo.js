import assert from 'node:assert/strict';
import test from 'node:test';
import mojo from '../src/core.ts';
import yamlConfigPlugin from '../src/plugins/yaml-config.ts';
import {app} from './support/js/yamlconfig-app/app.js';
import Path from '@mojojs/path';

test('YAMLConfig app', async t => {
  const ua = await app.newTestUserAgent();
  t.after(() => ua.stop());

  await t.test('External app with config', async () => {
    assert.deepEqual(app.config, {name: 'Bond. James Bond', drink: 'Martini', car: 'Aston Martin', ext: 'works'});
    (await ua.getOk('/')).statusIs(200).bodyIs('My name is Bond. James Bond.');
  });

  await t.test('Named config file', () => {
    const app = mojo();
    app.log.level = 'debug';
    app.config = {name: 'overridden', extra: 'option'};
    const file = Path.currentFile()
      .dirname()
      .child('support', 'js', 'yamlconfig-app', 'custom', 'named.yml')
      .toString();
    app.plugin(yamlConfigPlugin, {file});
    assert.deepEqual(app.config, {name: 'namedConfig', extra: 'option', deep: {option: ['deep']}});
  });

  await t.test('Named config file with custom mode', () => {
    const app = mojo({mode: 'test'});
    app.config = {name: 'overridden', extra: 'option'};
    const file = Path.currentFile()
      .dirname()
      .child('support', 'js', 'yamlconfig-app', 'custom', 'named.yml')
      .toString();
    app.plugin(yamlConfigPlugin, {file});
    assert.deepEqual(app.config, {name: 'namedConfig', extra: 'required', deep: {option: ['deep']}});
  });

  await t.test('Invalid config file', async () => {
    const dir = await Path.tempDir();
    const file = dir.child('config.yml');
    await file.writeFile('name: [invalid');
    assert.throws(() => mojo().plugin(yamlConfigPlugin, {file: file.toString()}), {name: 'SyntaxError'});
  });
});
