import assert from 'node:assert/strict';
import test from 'node:test';
import {Pattern} from '../src/router/pattern.ts';

test('Text pattern', () => {
  const pattern = new Pattern('/test/123');
  assert.deepEqual(pattern.match('/test/123', {isEndpoint: false}), {});
  assert.deepEqual(pattern.match('/test', {isEndpoint: false}), null);
});

test('Normal pattern with text, placeholders and a default value', () => {
  const pattern = new Pattern('/test/<controller>/:action', {defaults: {action: 'index'}});
  assert.deepEqual(pattern.match('/test/foo/bar', {isEndpoint: true}), {controller: 'foo', action: 'bar'});
  assert.deepEqual(pattern.match('/test/foo', {isEndpoint: false}), {controller: 'foo', action: 'index'});
  assert.deepEqual(pattern.match('/test/foo/', {isEndpoint: false}), {controller: 'foo', action: 'index'});
  assert.deepEqual(pattern.match('/test/', {isEndpoint: false}), null);
  assert.equal(pattern.render({controller: 'foo'}, {isEndpoint: false}), '/test/foo');

  const pattern2 = new Pattern().parse('/foo/:bar');
  pattern2.defaults = {...pattern2.defaults, bar: 'baz'};
  assert.deepEqual(pattern2.match('/foo/bar', {isEndpoint: false}), {bar: 'bar'});
  assert.deepEqual(pattern2.match('/foo', {isEndpoint: false}), {bar: 'baz'});
});

test('Optional placeholder in the middle', () => {
  const pattern = new Pattern('/test<name>123');
  pattern.defaults = {name: 'foo'};
  assert.deepEqual(pattern.match('/test123', {isEndpoint: true}), {name: 'foo'});
  assert.deepEqual(pattern.match('/testbar123', {isEndpoint: true}), {name: 'bar'});
  assert.deepEqual(pattern.match('/test/123', {isEndpoint: false}), null);
  assert.equal(pattern.render({}, {isEndpoint: false}), '/testfoo123');
  assert.equal(pattern.render({name: 'bar'}, {isEndpoint: false}), '/testbar123');
  pattern.defaults = {name: ''};
  assert.deepEqual(pattern.match('/test123', {isEndpoint: true}), {name: ''});
  assert.equal(pattern.render({}, {isEndpoint: false}), '/test123');

  const pattern2 = new Pattern('/test/:name/123');
  pattern2.defaults = {name: 'foo'};
  assert.deepEqual(pattern2.match('/test/123', {isEndpoint: true}), {name: 'foo'});
  assert.deepEqual(pattern2.match('/test/bar/123', {isEndpoint: true}), {name: 'bar'});
  assert.deepEqual(pattern2.match('/test', {isEndpoint: false}), null);
  assert.equal(pattern2.render({}, {isEndpoint: false}), '/test/foo/123');
  assert.equal(pattern2.render({name: 'bar'}, {isEndpoint: false}), '/test/bar/123');
});

test('Multiple optional placeholders in the middle', () => {
  const pattern = new Pattern('/test/:a/123/:b/456');
  pattern.defaults = {a: 'a', b: 'b'};
  assert.deepEqual(pattern.match('/test/123/456', {isEndpoint: true}), {a: 'a', b: 'b'});
  assert.deepEqual(pattern.match('/test/c/123/456', {isEndpoint: true}), {a: 'c', b: 'b'});
  assert.deepEqual(pattern.match('/test/123/c/456', {isEndpoint: true}), {a: 'a', b: 'c'});
  assert.deepEqual(pattern.match('/test/c/123/d/456', {isEndpoint: true}), {a: 'c', b: 'd'});
  assert.equal(pattern.render({}, {isEndpoint: false}), '/test/a/123/b/456');
  assert.equal(pattern.render({a: 'c'}, {isEndpoint: false}), '/test/c/123/b/456');
  assert.equal(pattern.render({b: 'c'}, {isEndpoint: false}), '/test/a/123/c/456');
  assert.equal(pattern.render({a: 'c', b: 'd'}, {isEndpoint: false}), '/test/c/123/d/456');
});

test('Root', () => {
  const pattern = new Pattern('/');
  assert.equal(pattern.unparsed, '');
  pattern.defaults = {action: 'index'};
  assert.deepEqual(pattern.match('/test/foo/bar', {isEndpoint: false}), null);
  assert.deepEqual(pattern.match('/', {isEndpoint: false}), {action: 'index'});
  assert.equal(pattern.render({}, {isEndpoint: false}), '');
  assert.equal(pattern.render({ext: 'txt'}, {isEndpoint: true}), '.txt');
});

test('Regex in pattern', () => {
  const pattern = new Pattern('/test/<controller>/:action/<id>', {constraints: {id: /\d+/}});
  pattern.defaults = {action: 'index', id: 1};
  assert.deepEqual(pattern.match('/test/foo/bar/203', {isEndpoint: false}), {
    controller: 'foo',
    action: 'bar',
    id: '203'
  });
  assert.deepEqual(pattern.match('/test/foo/bar/baz', {isEndpoint: false}), null);
  assert.equal(pattern.render({controller: 'zzz', action: 'index', id: 13}, {isEndpoint: false}), '/test/zzz/index/13');
  assert.equal(pattern.render({controller: 'zzz'}, {isEndpoint: false}), '/test/zzz');
});

test('Quoted placeholders', () => {
  const pattern = new Pattern('/<:controller>test/<action>', {defaults: {action: 'index'}});
  assert.deepEqual(pattern.match('/footest/bar', {isEndpoint: false}), {controller: 'foo', action: 'bar'});
  assert.equal(pattern.render({controller: 'zzz', action: 'lala'}, {isEndpoint: false}), '/zzztest/lala');
  assert.deepEqual(pattern.match('/test/lala', {isEndpoint: false}), null);
});

test('Relaxed', () => {
  const pattern = new Pattern('/test/#controller/:action');
  assert.deepEqual(pattern.match('/test/foo.bar/baz', {isEndpoint: false}), {controller: 'foo.bar', action: 'baz'});
  assert.equal(pattern.render({controller: 'foo.bar', action: 'baz'}, {isEndpoint: false}), '/test/foo.bar/baz');

  const pattern2 = new Pattern('/test/<#groovy>');
  assert.deepEqual(pattern2.match('/test/foo.bar', {isEndpoint: false}), {groovy: 'foo.bar'});
  assert.deepEqual(pattern2.defaults.ext, undefined);
  assert.equal(pattern2.render({groovy: 'foo.bar'}, {isEndpoint: false}), '/test/foo.bar');
});

test('Wildcard', () => {
  const pattern = new Pattern('/test/<:controller>/<*action>');
  assert.deepEqual(pattern.match('/test/foo/bar.baz/yada', {isEndpoint: false}), {
    controller: 'foo',
    action: 'bar.baz/yada'
  });
  assert.equal(
    pattern.render({controller: 'foo', action: 'bar.baz/yada'}, {isEndpoint: false}),
    '/test/foo/bar.baz/yada'
  );

  const pattern2 = new Pattern('/tset/:controller/*action');
  assert.deepEqual(pattern2.match('/tset/foo/bar.baz/yada', {isEndpoint: false}), {
    controller: 'foo',
    action: 'bar.baz/yada'
  });
  assert.equal(
    pattern2.render({controller: 'foo', action: 'bar.baz/yada'}, {isEndpoint: false}),
    '/tset/foo/bar.baz/yada'
  );
});

test('Zero', () => {
  const pattern = new Pattern('/:id');
  assert.equal(pattern.render({id: 0}, {isEndpoint: false}), '/0');
  pattern.defaults = {id: 0};
  assert.equal(pattern.render({}, {isEndpoint: false}), '');
  assert.equal(pattern.render({id: 0}, {isEndpoint: false}), '');
  assert.equal(pattern.render({id: 1}, {isEndpoint: false}), '/1');
  assert.deepEqual(pattern.match('/0', {isEndpoint: false}), {id: '0'});
});

test('Regex in path', () => {
  const pattern = new Pattern('/:test');
  assert.deepEqual(pattern.match('/test(test)(\\Qtest\\E)(', {isEndpoint: false}), {test: 'test(test)(\\Qtest\\E)('});
  assert.equal(pattern.render({test: '23'}, {isEndpoint: false}), '/23');
});

test('Regex in pattern', () => {
  const pattern = new Pattern('/.+<:test>');
  assert.deepEqual(pattern.match('/.+test', {isEndpoint: false}), {test: 'test'});
  assert.equal(pattern.render({test: '23'}, {isEndpoint: false}), '/.+23');
});

test('Unusual values', () => {
  const pattern = new Pattern('/:test');
  let value = decodeURIComponent('abc%3Ccba');
  assert.deepEqual(pattern.match(`/${value}`, {isEndpoint: false}), {test: value});
  assert.equal(pattern.render({test: value}, {isEndpoint: false}), '/abc%3Ccba');
  value = decodeURIComponent('abc%3Ecba');
  assert.deepEqual(pattern.match(`/${value}`, {isEndpoint: false}), {test: value});
  assert.equal(pattern.render({test: value}, {isEndpoint: false}), '/abc%3Ecba');
  value = decodeURIComponent('abc%25cba');
  assert.deepEqual(pattern.match(`/${value}`, {isEndpoint: false}), {test: value});
  assert.equal(pattern.render({test: value}, {isEndpoint: false}), '/abc%25cba');
  value = decodeURIComponent('abc%20cba');
  assert.deepEqual(pattern.match(`/${value}`, {isEndpoint: false}), {test: value});
  assert.equal(pattern.render({test: value}, {isEndpoint: false}), '/abc%20cba');
  value = 'abc%20cba';
  assert.deepEqual(pattern.match(`/${value}`, {isEndpoint: false}), {test: value});
  assert.equal(pattern.render({test: value}, {isEndpoint: false}), '/abc%2520cba');
});

test('Escaped characters', () => {
  const pattern = new Pattern('/:foo/#bar/*baz');
  assert.equal(
    pattern.render({foo: '../a', bar: 'b/%2F', baz: 'c/d%2Fe?f#g'}, {isEndpoint: false}),
    '/..%2Fa/b%2F%252F/c/d%252Fe%3Ff%23g'
  );
  assert.equal(pattern.render({foo: 'a', bar: 'b', baz: 'c', ext: 'd/e'}, {isEndpoint: true}), '/a/b/c.d%2Fe');
});

test('Extension detection', () => {
  const pattern = new Pattern('/test');
  pattern.defaults = {action: 'index'};
  pattern.constraints = {ext: ['xml', 'html']};
  assert.deepEqual(pattern.match('/test.xml', {isEndpoint: true}), {action: 'index', ext: 'xml'});
  assert.deepEqual(pattern.match('/test.html', {isEndpoint: true}), {action: 'index', ext: 'html'});
  assert.deepEqual(pattern.match('/test.json', {isEndpoint: false}), null);

  const pattern2 = new Pattern('/test.json');
  pattern2.defaults = {action: 'index'};
  assert.deepEqual(pattern2.match('/test.json', {isEndpoint: false}), {action: 'index'});
  assert.deepEqual(pattern2.match('/test.json', {isEndpoint: true}), {action: 'index'});
  assert.deepEqual(pattern2.match('/test.xml', {isEndpoint: false}), null);
  assert.deepEqual(pattern2.match('/test', {isEndpoint: false}), null);

  const pattern3 = new Pattern('/test');
  pattern3.defaults = {action: 'index'};
  assert.deepEqual(pattern3.match('/test.xml', {isEndpoint: false}), null);
  assert.deepEqual(pattern3.match('/test', {isEndpoint: false}), {action: 'index'});

  const pattern4 = new Pattern('/test', {constraints: {ext: 'txt'}, defaults: {ext: null}});
  assert.deepEqual(pattern4.match('/test.txt', {isEndpoint: true}), {ext: 'txt'});
  assert.deepEqual(pattern4.match('/test', {isEndpoint: true}), {ext: null});
  assert.deepEqual(pattern4.match('/test.xml', {isEndpoint: false}), null);
});

test('Versioned pattern', () => {
  const pattern = new Pattern('/:test/v1.0', {defaults: {action: 'index', ext: 'html'}});
  const result = pattern.match('/foo/v1.0', {isEndpoint: true});
  assert.deepEqual(result, {test: 'foo', action: 'index', ext: 'html'});
  assert.equal(pattern.render(result, {isEndpoint: false}), '/foo/v1.0');
  assert.equal(pattern.render(result, {isEndpoint: true}), '/foo/v1.0.html');
  assert.equal(pattern.render(result, {isEndpoint: false}), '/foo/v1.0');
  assert.equal(pattern.render({...result, ext: undefined}, {isEndpoint: true}), '/foo/v1.0');
});

test('Versioned pattern with extension', () => {
  const pattern = new Pattern('/:test/v1.0', {defaults: {a: 'b', ext: 'html'}, constraints: {ext: ['gz']}});
  const result = pattern.match('/foo/v1.0.gz', {isEndpoint: true});
  assert.deepEqual(result, {test: 'foo', a: 'b', ext: 'gz'});
  assert.equal(pattern.render(result, {isEndpoint: false}), '/foo/v1.0');
  assert.equal(pattern.render(result, {isEndpoint: true}), '/foo/v1.0.gz');
  assert.deepEqual(pattern.match('/foo/v2.0', {isEndpoint: true}), null);
});

test('Special placeholder names', () => {
  const pattern = new Pattern('/:');
  let result = pattern.match('/foo', {isEndpoint: true});
  assert.deepEqual(result, {'': 'foo'});
  assert.equal(pattern.render(result, {isEndpoint: true}), '/foo');
  assert.equal(pattern.render({'': 'bar'}, {isEndpoint: true}), '/bar');

  const pattern2 = new Pattern('/#');
  result = pattern2.match('/foo.bar', {isEndpoint: true});
  assert.deepEqual(result, {'': 'foo.bar'});
  assert.equal(pattern2.render(result, {isEndpoint: true}), '/foo.bar');
  assert.equal(pattern2.render({'': 'bar.baz'}, {isEndpoint: true}), '/bar.baz');

  const pattern3 = new Pattern('/*');
  result = pattern3.match('/foo/bar', {isEndpoint: true});
  assert.deepEqual(result, {'': 'foo/bar'});
  assert.equal(pattern3.render(result, {isEndpoint: true}), '/foo/bar');
  assert.equal(pattern3.render({'': 'bar/baz'}, {isEndpoint: true}), '/bar/baz');

  const pattern4 = new Pattern('/:/:0');
  result = pattern4.match('/foo/bar', {isEndpoint: true});
  assert.deepEqual(result, {'': 'foo', 0: 'bar'});
  assert.equal(pattern4.render(result, {isEndpoint: true}), '/foo/bar');
  assert.equal(pattern4.render({'': 'bar', 0: 'baz'}, {isEndpoint: true}), '/bar/baz');

  const pattern5 = new Pattern('/<:>test/<0>');
  result = pattern5.match('/footest/bar', {isEndpoint: true});
  assert.deepEqual(result, {'': 'foo', 0: 'bar'});
  assert.equal(pattern5.render(result, {isEndpoint: true}), '/footest/bar');

  const pattern6 = new Pattern('/<>test');
  result = pattern6.match('/footest', {isEndpoint: true});
  assert.deepEqual(result, {'': 'foo'});
  assert.equal(pattern6.render(result, {isEndpoint: true}), '/footest');
});

test('Normalize slashes', () => {
  const pattern = new Pattern(':foo/');
  let result = pattern.match('/bar', {isEndpoint: true});
  assert.deepEqual(result, {foo: 'bar'});
  assert.equal(pattern.render(result, {isEndpoint: true}), '/bar');

  const pattern2 = new Pattern('//:foo//bar//');
  result = pattern2.match('/foo/bar', {isEndpoint: true});
  assert.deepEqual(result, {foo: 'foo'});
  assert.equal(pattern2.render(result, {isEndpoint: true}), '/foo/bar');

  const pattern3 = new Pattern('//');
  result = pattern3.match('/', {isEndpoint: true});
  assert.deepEqual(result, {});
  assert.equal(pattern3.render(result, {isEndpoint: true}), '');

  const pattern4 = new Pattern('0');
  result = pattern4.match('/0', {isEndpoint: true});
  assert.deepEqual(result, {});
  assert.equal(pattern4.render(result, {isEndpoint: true}), '/0');
});

test('Optional extension with constraint', () => {
  const pattern = new Pattern('/', {defaults: {ext: 'txt'}, constraints: {ext: ['txt']}});
  assert.deepEqual(pattern.match('/', {isEndpoint: true}), {ext: 'txt'});
  assert.deepEqual(pattern.match('/.txt', {isEndpoint: true}), {ext: 'txt'});
  assert.deepEqual(pattern.match('/.json', {isEndpoint: true}), null);

  const pattern2 = new Pattern('/', {constraints: {ext: ['txt']}});
  assert.deepEqual(pattern2.match('/.txt', {isEndpoint: true}), {ext: 'txt'});
  assert.deepEqual(pattern2.match('/.json', {isEndpoint: true}), null);
  assert.deepEqual(pattern2.match('/', {isEndpoint: true}), null);

  const pattern3 = new Pattern('/test', {constraints: {ext: ['txt']}});
  assert.deepEqual(pattern3.match('/test.txt', {isEndpoint: true}), {ext: 'txt'});
  assert.deepEqual(pattern3.match('/test/.txt', {isEndpoint: true}), {ext: 'txt'});
  assert.deepEqual(pattern3.match('/test.json', {isEndpoint: true}), null);
  assert.deepEqual(pattern3.match('/test', {isEndpoint: true}), null);

  const pattern4 = new Pattern('/test', {defaults: {ext: 'txt'}, constraints: {ext: ['txt']}});
  assert.deepEqual(pattern4.match('/test', {isEndpoint: true}), {ext: 'txt'});
  assert.deepEqual(pattern4.match('/test/', {isEndpoint: true}), {ext: 'txt'});
  assert.deepEqual(pattern4.match('/test.txt', {isEndpoint: true}), {ext: 'txt'});
  assert.deepEqual(pattern4.match('/test/.txt', {isEndpoint: true}), {ext: 'txt'});
  assert.deepEqual(pattern4.match('/test.json', {isEndpoint: true}), null);
});

test('Unicode', () => {
  const pattern = new Pattern('/<one>♥<two>');
  const result = pattern.match('/i♥mojolicious', {isEndpoint: false});
  assert.deepEqual(result, {one: 'i', two: 'mojolicious'});
  assert.equal(pattern.render(result, {isEndpoint: true}), '/i♥mojolicious');
});

test('Placeholder types', () => {
  const pattern = new Pattern('/foo/<bar:num>/baz', {types: {num: /\d+/}});
  const result = pattern.match('/foo/23/baz', {isEndpoint: true});
  assert.deepEqual(result, {bar: '23'});
  assert.equal(pattern.render(result, {isEndpoint: true}), '/foo/23/baz');
  assert.deepEqual(pattern.match('/foo/bar/baz', {isEndpoint: true}), null);

  const pattern2 = new Pattern('/foo/<bar:color>/baz', {types: {color: ['blue', 'red']}});
  assert.deepEqual(pattern2.match('/foo/blue/baz', {isEndpoint: false}), {bar: 'blue'});
  assert.deepEqual(pattern2.match('/foo/red/baz', {isEndpoint: false}), {bar: 'red'});
  assert.deepEqual(pattern2.match('/foo/green/baz', {isEndpoint: false}), null);
});

test('Missing placeholder type (never matches)', () => {
  const pattern = new Pattern('/foo/<bar:unknown>');
  assert.deepEqual(pattern.types.unknown, undefined);
  assert.deepEqual(pattern.match('/foo/23', {isEndpoint: true}), null);
  assert.deepEqual(pattern.match('/foo/bar', {isEndpoint: true}), null);
  assert.deepEqual(pattern.match('/foo', {isEndpoint: true}), null);
});

test('Successive placeholders', async t => {
  const match = (pattern, path, isEndpoint = false) => new Pattern(...pattern).match(path, {isEndpoint});

  await t.test('Extension', () => {
    const pattern = ['/<a>-<b>-<c>', {constraints: {ext: ['html']}}];
    assert.deepEqual(match(pattern, '/1-2-3-4.html', true), {a: '1-2', b: '3', c: '4', ext: 'html'});
    assert.deepEqual(match(pattern, '/-----.html', true), {a: '-', b: '-', c: '-', ext: 'html'});
    assert.deepEqual(match(pattern, '/1-2.html', true), null);
    assert.deepEqual(match(pattern, '/1-2-3/4.html', true), null);
  });

  await t.test('More text', () => {
    const pattern = ['/foo-<a>-<b>-bar/<c><d>.baz'];
    assert.deepEqual(match(pattern, '/foo-1-bar-2-bar/345.baz'), {a: '1-bar', b: '2', c: '34', d: '5'});
    assert.deepEqual(match(pattern, '/foo-1-2/34.baz'), null);
    const pattern2 = ['/<a>-<b>-<c>-edit'];
    assert.deepEqual(match(pattern2, '/1-2-3-4-edit'), {a: '1-2', b: '3', c: '4'});
    assert.deepEqual(match(pattern2, '/1-edit-2-3-edit'), {a: '1-edit', b: '2', c: '3'});
    assert.deepEqual(match(pattern2, '/-------edit'), {a: '--', b: '-', c: '-'});
    assert.deepEqual(match(pattern2, '/1-2-edit'), null);
    assert.deepEqual(match(pattern2, '/1-edit-2-3'), null);
    assert.deepEqual(match(pattern2, '/1-2-3-edit-4'), null);
    assert.deepEqual(match(pattern2, '/1-edit' + '-'.repeat(2000)), null);
  });

  await t.test('Other placeholder types', () => {
    assert.deepEqual(match(['/<a>-<b><#c>'], '/1-2-34'), {a: '1-2', b: '3', c: '4'});
    assert.deepEqual(match(['/<a>-<b><c>', {constraints: {c: /\d+/}}], '/1-2-34'), {a: '1-2', b: '3', c: '4'});

    const pattern = ['/<a>-<b>-<c>-<d:num>', {types: {num: /[0-9]+/}}];
    assert.deepEqual(match(pattern, '/1-2-3-4-5'), {a: '1-2', b: '3', c: '4', d: '5'});
    assert.deepEqual(match(pattern, '/1-2-3--5'), {a: '1', b: '2', c: '3-', d: '5'});
    assert.deepEqual(match(pattern, '/1-2-3-4-x'), null);
    assert.deepEqual(match(pattern, '/' + '-'.repeat(2000)), null);
    const pattern2 = ['/<a>-<b>-<c>-<d>/<e>', {constraints: {d: ['foo', 'bar']}}];
    assert.deepEqual(match(pattern2, '/1-2-3-4-bar/5'), {a: '1-2', b: '3', c: '4', d: 'bar', e: '5'});
    assert.deepEqual(match(pattern2, '/' + '-bar'.repeat(500) + '/'), null);
    for (const d of ['<#d>', '<*d>']) {
      const pattern3 = [`/<a>-<b>-<c>-${d}/x`];
      assert.deepEqual(match(pattern3, '/1-2-3-4-5.6/x'), {a: '1-2', b: '3', c: '4', d: '5.6'});
      assert.deepEqual(match(pattern3, '/' + '-'.repeat(2000)), null);
      const pattern4 = [`/<a>-<b>-<c>-${d}`, {constraints: {ext: ['html']}}];
      assert.deepEqual(match(pattern4, '/1-2-3-4-5.6.html', true), {a: '1-2', b: '3', c: '4', d: '5.6', ext: 'html'});
      assert.deepEqual(match(pattern4, '/' + '-'.repeat(2000), true), null);
    }
  });

  await t.test('Constraint with more than one possible match', () => {
    const pattern = ['/<a>-<b><c>', {constraints: {c: ['b', 'bbc'], ext: ['html']}}];
    assert.deepEqual(match(pattern, '/1-2bbc.html', true), {a: '1', b: '2', c: 'bbc', ext: 'html'});
    assert.deepEqual(match(pattern, '/1-2bbc.txt', true), null);
    const pattern2 = ['/<a>-<b>-<c>', {constraints: {c: /[^.]+/, ext: ['html', 'json']}}];
    assert.deepEqual(match(pattern2, '/1-2-3-4.json', true), {a: '1-2', b: '3', c: '4', ext: 'json'});
    assert.deepEqual(match(pattern2, '/' + '-'.repeat(2000) + '.txt', true), null);
  });

  await t.test('Constraint with capture group', () => {
    for (const c of [/(\d)\d*/, /(?<first>\d)\d*/, /[(\d](\d)/]) {
      const {a, b, c: value} = match(['/<a>-<b>-<c>', {constraints: {c}}], '/1-2-34');
      assert.deepEqual([a, b, value], ['1', '2', '34']);
    }
  });

  await t.test('Optional placeholder', () => {
    const pattern = ['/<a>-<b>', {defaults: {b: 'test'}}];
    assert.deepEqual(match(pattern, '/1-2-3', true), {a: '1-2', b: '3'});
    assert.deepEqual(match(pattern, '/1-2-', true), {a: '1-2', b: 'test'});
    const pattern2 = ['/<a>-<b>-edit', {defaults: {b: 'test'}}];
    assert.deepEqual(match(pattern2, '/1-2-edit'), {a: '1', b: '2'});
    assert.deepEqual(match(pattern2, '/1--edit'), {a: '1', b: 'test'});
    assert.deepEqual(match(pattern2, '/1-edit'), null);
  });
});
