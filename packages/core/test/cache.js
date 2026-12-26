import assert from 'node:assert/strict';
import test from 'node:test';
import {Cache} from '../src/cache.ts';

test('Cache', async t => {
  await t.test('Basics', () => {
    const cache = new Cache();
    assert.equal(cache.max, 100);
    cache.max = 2;
    assert.deepEqual(cache.get('foo'), undefined);
    assert.equal(cache.size, 0);

    cache.set('foo', 'bar');
    assert.equal(cache.get('foo'), 'bar');
    assert.equal(cache.size, 1);
    cache.set('bar', 'baz');
    assert.equal(cache.get('foo'), 'bar');
    assert.equal(cache.get('bar'), 'baz');
    assert.equal(cache.size, 2);
    cache.set('baz', 'yada');
    assert.deepEqual(cache.get('foo'), undefined);
    assert.equal(cache.get('bar'), 'baz');
    assert.equal(cache.get('baz'), 'yada');
    assert.equal(cache.size, 2);
    cache.set('yada', '23');
    assert.deepEqual(cache.get('foo'), undefined);
    assert.deepEqual(cache.get('bar'), undefined);
    assert.equal(cache.get('baz'), 'yada');
    assert.equal(cache.get('yada'), '23');

    cache.max = 1;
    cache.set('one', '1');
    cache.set('two', '2');
    assert.deepEqual(cache.get('foo'), undefined);
    assert.deepEqual(cache.get('bar'), undefined);
    assert.deepEqual(cache.get('baz'), undefined);
    assert.deepEqual(cache.get('yada'), undefined);
    assert.deepEqual(cache.get('one'), undefined);
    assert.equal(cache.get('two'), '2');
  });

  await t.test('Recently used entries are kept', () => {
    const cache = new Cache();
    cache.max = 2;
    cache.set('a', 1);
    cache.set('b', 2);
    assert.equal(cache.get('a'), 1);
    cache.set('c', 3);
    assert.equal(cache.get('a'), 1);
    assert.deepEqual(cache.get('b'), undefined);
    assert.equal(cache.get('c'), 3);
    assert.equal(cache.size, 2);

    // Popular entry survives many distinct keys
    const popular = new Cache();
    popular.max = 3;
    popular.set('a', 1);
    for (let i = 0; i < 10; i++) {
      assert.equal(popular.get('a'), 1);
      popular.set(`user${i}`, i);
    }
    assert.equal(popular.get('a'), 1);
    assert.equal(popular.get('user9'), 9);
    assert.equal(popular.get('user8'), 8);
    assert.deepEqual(popular.get('user7'), undefined);
    assert.equal(popular.size, 3);
  });

  await t.test('Prototype names', () => {
    const cache = new Cache();
    assert.deepEqual(cache.get('constructor'), undefined);
    cache.set('__proto__', 'works');
    assert.equal(cache.get('__proto__'), 'works');
    assert.equal(cache.size, 1);
  });

  await t.test('Replaced values', () => {
    const cache = new Cache();
    cache.max = 2;
    cache.set('foo', 1);
    cache.set('bar', 2);
    cache.set('bar', 3);
    assert.equal(cache.get('foo'), 1);
    assert.equal(cache.get('bar'), 3);
    assert.equal(cache.size, 2);
  });

  await t.test('Cache disabled', () => {
    const cache = new Cache();
    cache.max = 0;
    assert.deepEqual(cache.get('foo'), undefined);
    cache.set('foo', 'bar');
    assert.deepEqual(cache.get('foo'), undefined);
    assert.equal(cache.size, 0);
  });
});
