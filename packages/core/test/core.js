import assert from 'node:assert/strict';
import test from 'node:test';
import mojo, {
  CookieJar,
  jsonConfigPlugin,
  yamlConfigPlugin,
  util,
  Logger,
  Server,
  Session,
  TestUserAgent,
  UserAgent
} from '../src/core.ts';

test('Public API', async t => {
  await t.test('mojo', () => {
    assert.ok(mojo instanceof Function);
    const app = mojo();
    assert.ok(app.handleRequest instanceof Function);
  });

  await t.test('jsonConfigPlugin', () => {
    assert.ok(jsonConfigPlugin instanceof Function);
  });

  await t.test('yamlConfigPlugin', () => {
    assert.ok(yamlConfigPlugin instanceof Function);
  });

  await t.test('util', () => {
    assert.ok(util !== undefined);
    assert.ok(util.tablify instanceof Function);
  });

  await t.test('CookieJar', () => {
    assert.ok(CookieJar !== undefined);
    const jar = new CookieJar();
    assert.ok(jar.loadCookies instanceof Function);
  });

  await t.test('UserAgent', () => {
    assert.ok(UserAgent !== undefined);
    const ua = new UserAgent();
    assert.ok(ua.request instanceof Function);
  });

  await t.test('Logger', () => {
    assert.ok(Logger !== undefined);
    const log = new Logger();
    assert.ok(log.debug instanceof Function);
  });

  await t.test('Server', () => {
    assert.ok(Server !== undefined);
    assert.ok(Server.listenArgsForURL instanceof Function);
  });

  await t.test('Session', () => {
    assert.ok(Session !== undefined);
    assert.ok(Session.encrypt instanceof Function);
  });

  await t.test('TestUserAgent', () => {
    assert.ok(TestUserAgent !== undefined);
    const ua = new TestUserAgent();
    assert.ok(ua.getOk instanceof Function);
  });
});
