import assert from 'node:assert/strict';
import test from 'node:test';
import {Mime} from '../src/mime.ts';

test('MIME', async t => {
  await t.test('Types', () => {
    const mime = new Mime();
    assert.equal(mime.extType('txt'), 'text/plain; charset=utf-8');
    assert.equal(mime.extType('json'), 'application/json; charset=utf-8');
    assert.equal(mime.extType('yaml'), 'text/yaml; charset=utf-8');
    assert.equal(mime.extType('html'), 'text/html; charset=utf-8');
    assert.equal(mime.extType('css'), 'text/css');
    assert.equal(mime.extType('xml'), 'application/xml');
    assert.deepEqual(mime.extType('.unknown'), null);
    assert.deepEqual(mime.extType('unknown'), null);
    assert.equal(mime.extType('html.tmpl'), null);
  });

  await t.test('Detect common MIME types', () => {
    const mime = new Mime();
    assert.deepEqual(mime.detect('application/atom+xml'), ['atom']);
    assert.deepEqual(mime.detect('application/octet-stream'), ['bin']);
    assert.deepEqual(mime.detect('text/css'), ['css']);
    assert.deepEqual(mime.detect('image/gif'), ['gif']);
    assert.deepEqual(mime.detect('application/gzip'), ['gz']);
    assert.deepEqual(mime.detect('text/html'), ['html']);
    assert.deepEqual(mime.detect('image/x-icon'), ['ico']);
    assert.deepEqual(mime.detect('image/jpeg'), ['jpg']);
    assert.deepEqual(mime.detect('application/javascript'), ['js']);
    assert.deepEqual(mime.detect('text/javascript'), ['js']);
    assert.deepEqual(mime.detect('application/json'), ['json']);
    assert.deepEqual(mime.detect('text/yaml'), ['yaml']);
    assert.deepEqual(mime.detect('audio/mpeg'), ['mpga']);
    assert.deepEqual(mime.detect('video/mp4'), ['mp4']);
    assert.deepEqual(mime.detect('audio/ogg'), ['oga']);
    assert.deepEqual(mime.detect('video/ogg'), ['ogv']);
    assert.deepEqual(mime.detect('application/pdf'), ['pdf']);
    assert.deepEqual(mime.detect('image/png'), ['png']);
    assert.deepEqual(mime.detect('application/rss+xml'), ['rss']);
    assert.deepEqual(mime.detect('image/svg+xml'), ['svg']);
    assert.deepEqual(mime.detect('font/ttf'), ['ttf']);
    assert.deepEqual(mime.detect('text/plain'), ['txt']);
    assert.deepEqual(mime.detect('video/webm'), ['webm']);
    assert.deepEqual(mime.detect('font/woff'), ['woff']);
    assert.deepEqual(mime.detect('font/woff2'), ['woff2']);
    assert.deepEqual(mime.detect('application/xml'), ['xml']);
    assert.deepEqual(mime.detect('text/xml'), ['xml']);
    assert.deepEqual(mime.detect('application/zip'), ['zip']);
  });

  await t.test('Detect special cases', () => {
    const mime = new Mime();
    assert.deepEqual(mime.detect(''), []);
    assert.deepEqual(mime.detect('Application/Xml'), ['xml']);
    assert.deepEqual(mime.detect(' Text/Xml '), ['xml']);
    assert.deepEqual(mime.detect('APPLICATION/XML'), ['xml']);
    assert.deepEqual(mime.detect('TEXT/XML'), ['xml']);
    assert.deepEqual(mime.detect('text/html;q=0.9'), ['html']);
    assert.deepEqual(mime.detect('TEXT/HTML;Q=0.9'), ['html']);
  });

  await t.test('Alternatives', () => {
    const mime = new Mime();
    assert.deepEqual(mime.detect('application/json'), ['json']);
    assert.deepEqual(mime.detect('text/x-json'), []);
    assert.deepEqual(mime.detect('APPLICATION/JsoN'), ['json']);
    assert.deepEqual(mime.detect('text/html'), ['html']);
    assert.equal(mime.extType('json'), 'application/json; charset=utf-8');
    assert.equal(mime.extType('htm'), 'text/html');
    assert.equal(mime.extType('html'), 'text/html; charset=utf-8');
  });

  await t.test('Prioritize', () => {
    const mime = new Mime();
    assert.deepEqual(mime.detect('text/plain'), ['txt']);
    assert.deepEqual(mime.detect('text/plain,text/html'), ['txt', 'html']);
    assert.deepEqual(mime.detect(`text/plain${' '.repeat(100)},\ttext/html\t`), ['txt', 'html']);
    assert.deepEqual(mime.detect('TEXT/HTML; q=0.8 '), ['html']);
    assert.deepEqual(mime.detect('TEXT/HTML  ;  q  =  0.8 '), ['html']);
    assert.deepEqual(mime.detect('TEXT/HTML;Q=0.8,text/plain;Q=0.9'), ['txt', 'html']);
    assert.deepEqual(mime.detect(' TEXT/HTML , text/plain;Q=0.9'), ['html', 'txt']);
    assert.deepEqual(mime.detect('text/plain;q=0.5, text/xml, application/xml;q=0.1'), ['xml', 'txt', 'xml']);
    assert.deepEqual(mime.detect('application/json, text/javascript, X/*; q=0.01'), ['json', 'js']);
  });

  await t.test('Custom types', () => {
    const mime = new Mime();
    mime.custom.foo = 'application/foo';
    mime.custom.bar = 'text/bar; charset=utf-8';

    assert.deepEqual(mime.detect('application/foo'), ['foo']);
    assert.deepEqual(mime.detect('text/bar'), ['bar']);
    assert.deepEqual(mime.detect('application/bar'), []);
    assert.deepEqual(mime.detect('text/bar, font/woff, text/plain'), ['bar', 'woff', 'txt']);
    assert.deepEqual(mime.detect('text/bar, font/woff; q=9, text/plain'), ['woff', 'bar', 'txt']);

    assert.deepEqual(mime.extType('foo'), 'application/foo');
    assert.deepEqual(mime.extType('bar'), 'text/bar; charset=utf-8');
  });
});
