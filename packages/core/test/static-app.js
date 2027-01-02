import assert from 'node:assert/strict';
import test from 'node:test';
import mojo from '../src/core.ts';
import {app} from './support/js/static-app/index.js';
import Path from '@mojojs/path';

test('Static app', async t => {
  const ua = await app.newTestUserAgent();
  t.after(() => ua.stop());

  await t.test('Bundled files', async () => {
    (await ua.getOk('/static/mojo/failraptor.png')).statusIs(200).typeIs('image/png').headerExists('Content-Length');
    (await ua.getOk('/static/mojo/favicon.ico'))
      .statusIs(200)
      .typeIs('image/vnd.microsoft.icon')
      .headerExists('Content-Length');
    (await ua.getOk('/static/mojo/cloud-2x.png')).statusIs(200).typeIs('image/png').headerExists('Content-Length');
    (await ua.getOk('/static/mojo/cloud.png')).statusIs(200).typeIs('image/png').headerExists('Content-Length');
    (await ua.getOk('/static/mojo/logo-white-2x.png')).statusIs(200).typeIs('image/png').headerExists('Content-Length');
    (await ua.getOk('/static/mojo/logo-white.png')).statusIs(200).typeIs('image/png').headerExists('Content-Length');
    (await ua.getOk('/static/mojo/mojo.js')).statusIs(200).typeIs('text/javascript').headerExists('Content-Length');
    (await ua.getOk('/static/mojo/mojo.css')).statusIs(200).typeIs('text/css').headerExists('Content-Length');
    (await ua.getOk('/static/mojo/no-raptor.png')).statusIs(200).typeIs('image/png').headerExists('Content-Length');
    (await ua.getOk('/static/mojo/not-found.png')).statusIs(200).typeIs('image/png').headerExists('Content-Length');
  });

  await t.test('File names', () => {
    assert.equal(app.static.filePath('/index.html'), '/static/index.html');
    assert.equal(app.static.filePath('index.html'), '/static/index.html');
  });

  await t.test('0', async () => {
    (await ua.getOk('/static/0')).statusIs(200).headerIs('Content-Length', '1').bodyIs('0');
    (await ua.getOk('/0')).statusIs(200).headerIs('Content-Length', '4').bodyIs('Zero');
  });

  await t.test('Directories', async () => {
    (await ua.getOk('/static/test/one.txt')).statusIs(200).bodyLike(/works!/);

    (await ua.getOk('/static')).statusIs(404);
    (await ua.getOk('/static/')).statusIs(404);
    (await ua.getOk('/static/test')).statusIs(404);
    (await ua.getOk('/static/test/')).statusIs(404);
  });

  await t.test('Directory traversal', async () => {
    (await ua.getOk('/static/../../lib/mojo.js')).statusIs(404);
    (await ua.getOk('/static/..%2F..%2Flib/mojo.js')).statusIs(400);
    (await ua.getOk('/static/missing/..%2F..%2F..%2Flib/mojo.js')).statusIs(400);
    (await ua.getOk('/static/..%5C..%5Clib/mojo.js')).statusIs(404);
    (await ua.getOk('/static/missing/..%5C..%5C..%5Clib/mojo.js')).statusIs(404);
  });

  await t.test('Paths that are not canonical', async () => {
    (await ua.getOk('/static/hello.txt')).statusIs(200);
    (await ua.getOk('/static//hello.txt')).statusIs(404);
    (await ua.getOk('/static/%2Fhello.txt')).statusIs(404);
    (await ua.getOk('/static/test//one.txt')).statusIs(404);
    (await ua.getOk('/static/.../hello.txt')).statusIs(404);
    (await ua.getOk('/static/test/..%2Fhello.txt')).statusIs(400);
    (await ua.getOk('/statichello.txt')).statusIs(404);
  });

  await t.test('Prefix with trailing slash', async t => {
    for (const [prefix, path] of [
      ['/', '/mojo/mojo.css'],
      ['/static/', '/static/mojo/mojo.css']
    ]) {
      const app = mojo();
      app.log.level = 'fatal';
      app.static.prefix = prefix;
      const ua = await app.newTestUserAgent();
      t.after(() => ua.stop());
      (await ua.getOk(path)).statusIs(200).typeIs('text/css');
      assert.equal(app.static.filePath('mojo/mojo.css'), path);
      assert.equal(app.static.assetPath('foo.css'), `${prefix}assets/foo.css`);
    }
  });

  await t.test('Range', async () => {
    (await ua.getOk('/static/empty.txt'))
      .statusIs(200)
      .typeIs('text/plain; charset=utf-8')
      .headerIs('Content-Length', '0')
      .headerIs('Accept-Ranges', 'bytes')
      .bodyIs('');
    (await ua.getOk('/static/empty.txt', {headers: {Range: 'bytes=1-5'}}))
      .statusIs(416)
      .headerIs('Content-Range', 'bytes */0')
      .bodyIs('');
    (await ua.getOk('/static/empty.txt', {headers: {Range: 'bytes=-5'}})).statusIs(416);

    (await ua.getOk('/static/hello.txt'))
      .statusIs(200)
      .headerExists('Content-Type')
      .headerExists('Content-Length')
      .headerIs('Accept-Ranges', 'bytes')
      .bodyLike(/^Hello World!/);

    (await ua.getOk('/static/hello.txt', {headers: {Range: 'bytes=1-5'}}))
      .statusIs(206)
      .headerExists('Content-Type')
      .headerExists('Content-Length')
      .headerIs('Accept-Ranges', 'bytes')
      .headerLike('Content-Range', /^bytes 1-5\/\d+/)
      .bodyIs('ello ');
    (await ua.getOk('/static/hello.txt', {headers: {Range: 'bytes=-5'}}))
      .statusIs(206)
      .headerExists('Content-Type')
      .headerExists('Content-Length')
      .headerIs('Accept-Ranges', 'bytes')
      .headerIs('Content-Range', 'bytes 8-12/13')
      .bodyIs('rld!\n');
    (await ua.getOk('/static/hello.txt', {headers: {Range: 'bytes=-100'}}))
      .statusIs(206)
      .headerIs('Content-Range', 'bytes 0-12/13')
      .bodyIs('Hello World!\n');
    (await ua.getOk('/static/hello.txt', {headers: {Range: 'bytes=5-999'}}))
      .statusIs(206)
      .headerIs('Content-Length', '8')
      .headerIs('Content-Range', 'bytes 5-12/13')
      .bodyIs(' World!\n');
    (await ua.getOk('/static/hello.txt', {headers: {Range: 'bytes=1-'}}))
      .statusIs(206)
      .headerExists('Content-Type')
      .headerExists('Content-Length')
      .headerIs('Accept-Ranges', 'bytes')
      .headerLike('Content-Range', /^bytes 1-\d+\/\d+/)
      .bodyLike(/^ello World!/);
    (await ua.getOk('/static/hello.txt', {headers: {Range: 'bytes=4-'}}))
      .statusIs(206)
      .headerExists('Content-Type')
      .headerExists('Content-Length')
      .headerIs('Accept-Ranges', 'bytes')
      .headerLike('Content-Range', /^bytes 4-\d+\/\d+/)
      .bodyLike(/^o World!/);
    (await ua.getOk('/static/hello.txt', {headers: {Range: 'bytes=4-4'}}))
      .statusIs(206)
      .headerExists('Content-Type')
      .headerExists('Content-Length')
      .headerIs('Accept-Ranges', 'bytes')
      .headerLike('Content-Range', /^bytes 4-4\/\d+/)
      .bodyIs('o');
    (await ua.getOk('/static/hello.txt', {headers: {Range: 'bytes=0-0'}}))
      .statusIs(206)
      .headerExists('Content-Type')
      .headerExists('Content-Length')
      .headerIs('Accept-Ranges', 'bytes')
      .headerLike('Content-Range', /^bytes 0-\d+\/\d+/)
      .bodyIs('H');
    // Invalid ranges are ignored
    (await ua.getOk('/static/hello.txt', {headers: {Range: 'bytes=-'}}))
      .statusIs(200)
      .headerIs('Content-Length', '13')
      .headerIs('Accept-Ranges', 'bytes')
      .headerExistsNot('Content-Range')
      .bodyIs('Hello World!\n');
    (await ua.getOk('/static/hello.txt', {headers: {Range: 'bytes'}})).statusIs(200).bodyIs('Hello World!\n');
    (await ua.getOk('/static/hello.txt', {headers: {Range: 'foo=1-5'}})).statusIs(200).bodyIs('Hello World!\n');

    (await ua.getOk('/static/hello.txt', {headers: {Range: 'bytes=4-1'}}))
      .statusIs(416)
      .headerIs('Content-Range', 'bytes */13');
    (await ua.getOk('/static/hello.txt', {headers: {Range: 'bytes=13-'}}))
      .statusIs(416)
      .headerIs('Content-Range', 'bytes */13');
    (await ua.getOk('/static/hello.txt', {headers: {Range: 'bytes=-0'}}))
      .statusIs(416)
      .headerIs('Content-Range', 'bytes */13');
  });

  await t.test('Etag', async () => {
    (await ua.getOk('/static/hello.txt'))
      .statusIs(200)
      .headerExists('Content-Type')
      .headerExists('Content-Length')
      .headerExists('Accept-Ranges')
      .headerLike('Etag', /"\d+-\d+"/)
      .bodyLike(/Hello World!/);
  });

  await t.test('Last-Modified', async () => {
    (await ua.getOk('/static/hello.txt'))
      .statusIs(200)
      .headerExists('Content-Type')
      .headerExists('Content-Length')
      .headerExists('Accept-Ranges')
      .headerExists('Etag')
      .headerLike('Last-Modified', /\w+\W+(\d+)\W+(\w+)\W+(\d+)\W+(\d+):(\d+):(\d+)\W*\w+/)
      .bodyLike(/Hello World!/);
  });

  await t.test('If-None-Match', async () => {
    (await ua.getOk('/static/hello.txt'))
      .statusIs(200)
      .headerExists('Content-Type')
      .headerExists('Content-Length')
      .headerExists('Accept-Ranges')
      .headerLike('Etag', /"\d+-\d+"/)
      .bodyLike(/Hello World!/);
    const etag = ua.res.get('Etag');
    (await ua.getOk('/static/hello.txt', {headers: {'If-None-Match': etag}})).statusIs(304).bodyIs('');
    (await ua.getOk('/static/hello.txt', {headers: {'If-None-Match': `W/${etag}`}})).statusIs(304).bodyIs('');
    (await ua.getOk('/static/hello.txt', {headers: {'If-None-Match': `"whatever",${etag}`}})).statusIs(304).bodyIs('');
    (await ua.getOk('/static/hello.txt', {headers: {'If-None-Match': '*'}})).statusIs(304).bodyIs('');
    (await ua.getOk('/static/hello.txt', {headers: {'If-None-Match': '"whatever"'}})).statusIs(200);
    const future = new Date(Date.now() + 86400000).toUTCString();
    (await ua.getOk('/static/hello.txt', {headers: {'If-None-Match': '"whatever"', 'If-Modified-Since': future}}))
      .statusIs(200)
      .bodyLike(/Hello World!/);
    (await ua.getOk('/static/hello.txt', {headers: {'If-None-Match': `"whatever", ${etag}, "abcdef123345"`}}))
      .statusIs(304)
      .bodyIs('');

    (await ua.getOk('/static/hello.txt', {headers: {'If-None-Match': '"whatever", "abcdef123345"'}}))
      .statusIs(200)
      .headerExists('Content-Type')
      .headerExists('Content-Length')
      .headerExists('Accept-Ranges')
      .headerExists('Etag')
      .headerExists('Last-Modified')
      .bodyLike(/Hello World!/);
  });

  await t.test('If-None-Match without ETag', async () => {
    const future = new Date(Date.now() + 86400000).toUTCString();
    (await ua.getOk('/fresh', {headers: {'If-Modified-Since': future}})).statusIs(304);
    (await ua.getOk('/fresh', {headers: {'If-None-Match': '*', 'If-Modified-Since': future}}))
      .statusIs(200)
      .bodyIs('Not fresh');
  });

  await t.test('If-Modified-Since', async () => {
    (await ua.getOk('/static/hello.txt'))
      .statusIs(200)
      .headerExists('Content-Type')
      .headerExists('Content-Length')
      .headerExists('Accept-Ranges')
      .headerExists('Etag')
      .headerExists('Last-Modified')
      .bodyLike(/Hello World!/);

    const past = 'Sun, 06 Nov 1994 08:49:37 GMT';
    (await ua.getOk('/static/hello.txt', {headers: {'If-Modified-Since': past}}))
      .statusIs(200)
      .headerExists('Content-Type')
      .headerExists('Content-Length')
      .headerExists('Accept-Ranges')
      .headerExists('Etag')
      .headerExists('Last-Modified')
      .bodyLike(/Hello World!/);

    const future = new Date();
    future.setFullYear(future.getFullYear() + 1);
    (await ua.getOk('/static/hello.txt', {headers: {'If-Modified-Since': future.toUTCString()}}))
      .statusIs(304)
      .bodyIs('');

    const lastModified = ua.res.get('Last-Modified');
    (await ua.getOk('/static/hello.txt', {headers: {'If-Modified-Since': lastModified}})).statusIs(304).bodyIs('');

    (await ua.getOk('/static/hello.txt', {headers: {'If-Modified-Since': 'whatever'}}))
      .statusIs(200)
      .headerExists('Content-Type')
      .headerExists('Content-Length')
      .headerExists('Accept-Ranges')
      .headerExists('Etag')
      .headerExists('Last-Modified')
      .bodyLike(/Hello World!/);
  });

  await t.test('Methods', async () => {
    (await ua.getOk('/static/hello.txt'))
      .statusIs(200)
      .headerExists('Content-Type')
      .headerExists('Content-Length')
      .headerExists('Accept-Ranges')
      .headerExists('Etag')
      .headerExists('Last-Modified')
      .headerExistsNot('Cache-Control')
      .bodyLike(/Hello World!/);

    (await ua.headOk('/static/hello.txt'))
      .statusIs(200)
      .headerExists('Content-Type')
      .headerExists('Content-Length')
      .headerExists('Accept-Ranges')
      .headerExists('Etag')
      .headerExists('Last-Modified')
      .headerExistsNot('Cache-Control')
      .bodyIs('');

    (await ua.postOk('/static/hello.txt'))
      .statusIs(200)
      .headerExists('Content-Type')
      .headerExists('Content-Length')
      .headerExistsNot('Accept-Ranges')
      .headerExistsNot('Etag')
      .headerExistsNot('Last-Modified')
      .headerExistsNot('Cache-Control')
      .bodyIs('Route: POST');

    (await ua.putOk('/static/hello.txt'))
      .statusIs(200)
      .headerExists('Content-Type')
      .headerExists('Content-Length')
      .headerExistsNot('Accept-Ranges')
      .headerExistsNot('Etag')
      .headerExistsNot('Last-Modified')
      .headerExistsNot('Cache-Control')
      .bodyIs('Route: PUT');
  });

  await t.test('Assets', async () => {
    const ctx = app.newMockContext();
    assert.equal(ctx.urlForAsset('http://example.com'), 'http://example.com');
    assert.equal(ctx.urlForAsset('unknown.css'), '/static/assets/unknown.css');
    assert.equal(ctx.urlForAsset('foo.css'), '/static/assets/foo.ab1234cd5678ef.css');
    assert.equal(ctx.urlForAsset('/foo.css'), '/static/assets/foo.ab1234cd5678ef.css');
    assert.equal(ctx.urlForAsset('/foo.js'), '/static/assets/foo.ab1234cd5678ef.js');
    assert.equal(ctx.urlForAsset('foo/bar/baz.js'), '/static/assets/foo/bar/baz.development.js');
    assert.equal(ctx.urlForAsset('/foo/bar.js'), '/static/assets/foo/bar.321.js');
    assert.equal(ctx.urlForAsset('/foo/bar/test.min.js'), '/static/assets/foo/bar/test.ab1234cd5678ef.min.js');
    assert.equal(ctx.urlForAsset('/foo/bar/yada.css'), '/static/assets/foo/bar/yada.css');

    (await ua.getOk('/static/assets/unknown.css')).statusIs(404).headerExistsNot('Cache-Control');
    (await ua.getOk('/static/assets/foo.ab1234cd5678ef.css'))
      .statusIs(200)
      .headerExists('Content-Type')
      .headerExists('Content-Length')
      .headerIs('Cache-Control', 'no-cache')
      .bodyLike(/\* foo\.css asset/);
    (await ua.getOk('/static/assets/foo.ab1234cd5678ef.js'))
      .statusIs(200)
      .headerExists('Content-Type')
      .headerExists('Content-Length')
      .headerIs('Cache-Control', 'no-cache')
      .bodyLike(/\* foo\.js asset/);
    (await ua.getOk('/static/assets/foo/bar.321.js'))
      .statusIs(200)
      .headerExists('Content-Type')
      .headerExists('Content-Length')
      .headerIs('Cache-Control', 'no-cache')
      .bodyLike(/\* foo\/bar\.js asset/);
    (await ua.getOk('/static/assets/foo/bar/baz.development.js'))
      .statusIs(200)
      .headerExists('Content-Type')
      .headerExists('Content-Length')
      .headerIs('Cache-Control', 'no-cache')
      .bodyLike(/\* foo\/bar\/baz\.js development asset/);
    (await ua.getOk('/static/assets/foo/bar/baz.123.js'))
      .statusIs(200)
      .headerExists('Content-Type')
      .headerExists('Content-Length')
      .headerIs('Cache-Control', 'no-cache')
      .bodyLike(/\* foo\/bar\/baz\.js asset/);
    (await ua.getOk('/static/assets/foo/bar/test.ab1234cd5678ef.min.js'))
      .statusIs(200)
      .headerExists('Content-Type')
      .headerExists('Content-Length')
      .headerIs('Cache-Control', 'no-cache')
      .bodyLike(/\* foo\/bar\/test\.min\.js asset/);
    (await ua.getOk('/static/assets/foo/bar/yada.css'))
      .statusIs(200)
      .headerExists('Content-Type')
      .headerExists('Content-Length')
      .headerIs('Cache-Control', 'no-cache')
      .bodyLike(/\* foo\/bar\/yada\.css asset/);

    app.mode = 'production';
    (await ua.getOk('/static/assets/foo.ab1234cd5678ef.css'))
      .statusIs(200)
      .headerExists('Content-Type')
      .headerExists('Content-Length')
      .headerExistsNot('Cache-Control')
      .bodyLike(/\* foo\.css asset/);
  });

  await t.test('File sizes', async t => {
    const dir = await Path.tempDir();
    const sizeApp = mojo();
    sizeApp.log.level = 'fatal';
    sizeApp.static.publicPaths = [dir.toString()];
    const sizeUA = await sizeApp.newTestUserAgent();
    t.after(() => sizeUA.stop());

    for (const size of [0, 1, 65536, 65537, 200000]) {
      const content = 'a'.repeat(size);
      await dir.child('test.txt').writeFile(content);
      (await sizeUA.getOk('/static/test.txt')).statusIs(200).headerIs('Content-Length', `${size}`).bodyIs(content);
      (await sizeUA.headOk('/static/test.txt')).statusIs(200).headerIs('Content-Length', `${size}`).bodyIs('');
    }
  });

  await t.test('Etag for files with the same modification time', async t => {
    const dir = await Path.tempDir();
    const time = new Date('2000-01-01T00:00:00Z');
    for (const [name, content] of [
      ['one.txt', 'One'],
      ['two.txt', 'Two!']
    ]) {
      const file = dir.child(name);
      await file.writeFile(content);
      await file.utimes(time, time);
    }

    const sameTimeApp = mojo();
    sameTimeApp.log.level = 'fatal';
    sameTimeApp.static.publicPaths = [dir.toString()];
    const sameTimeUA = await sameTimeApp.newTestUserAgent();
    t.after(() => sameTimeUA.stop());
    (await sameTimeUA.getOk('/static/one.txt')).statusIs(200).bodyIs('One');
    const etag = sameTimeUA.res.get('Etag');
    (await sameTimeUA.getOk('/static/two.txt')).statusIs(200).bodyIs('Two!');
    assert.notEqual(sameTimeUA.res.get('Etag'), etag);
  });
});
