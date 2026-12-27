import assert from 'node:assert/strict';
import test from 'node:test';
import {UserAgentHeaders} from '../src/headers.ts';

test('Headers', async t => {
  await t.test('Basics', () => {
    const headers = new UserAgentHeaders();
    assert.deepEqual(headers.toObject(), {});
    assert.deepEqual(headers.get('Foo'), null);
    assert.deepEqual(headers.toArray(), []);

    const headers2 = new UserAgentHeaders(['Accept', 'text/plain']);
    assert.deepEqual(headers2.toObject(), {Accept: 'text/plain'});
    assert.equal(headers2.get('Accept'), 'text/plain');
    assert.deepEqual(headers2.get('Foo'), null);
    headers2.set('Foo', 'bar');
    assert.deepEqual(headers2.get('Foo'), 'bar');
    assert.deepEqual(headers2.get('fOO'), 'bar');
    assert.deepEqual(headers2.toObject(), {Accept: 'text/plain', Foo: 'bar'});
    assert.deepEqual(headers2.toArray(), ['Accept', 'text/plain', 'Foo', 'bar']);
    headers2.set('Foo', 'yada');
    assert.deepEqual(headers2.toArray(), ['Accept', 'text/plain', 'Foo', 'yada']);
    headers2.append('Foo', 'baz');
    assert.deepEqual(headers2.toArray(), ['Accept', 'text/plain', 'Foo', 'yada, baz']);
    assert.equal(headers2.toString(), 'Accept: text/plain\r\nFoo: yada, baz\r\n\r\n');
    headers2.remove('Foo');
    assert.deepEqual(headers2.toArray(), ['Accept', 'text/plain']);
    assert.deepEqual(headers2.get('Foo'), null);
  });

  await t.test('Cookies', () => {
    const headers = new UserAgentHeaders();
    headers.append('Set-Cookie', 'one=foo');
    assert.equal(headers.get('Set-Cookie'), 'one=foo');
    assert.deepEqual(headers.getAll('Set-Cookie'), ['one=foo']);
    assert.deepEqual(headers.toArray(), ['Set-Cookie', 'one=foo']);
    assert.deepEqual(headers.toObject(), {'Set-Cookie': 'one=foo'});
    headers.append('Set-Cookie', 'two=bar');
    assert.equal(headers.get('Set-Cookie'), 'one=foo, two=bar');
    assert.deepEqual(headers.getAll('Set-Cookie'), ['one=foo', 'two=bar']);
    assert.deepEqual(headers.toArray(), ['Set-Cookie', 'one=foo', 'Set-Cookie', 'two=bar']);
    assert.deepEqual(headers.toObject(), {'Set-Cookie': 'one=foo, two=bar'});
  });

  await t.test('Clone', () => {
    const headers = new UserAgentHeaders();
    headers.append('Connection', 'close').append('Connection', 'keep-alive');
    assert.equal(headers.get('Connection'), 'close, keep-alive');
    const clone = headers.clone();
    headers.set('Connection', 'nothing');
    assert.equal(headers.get('Connection'), 'nothing');
    assert.equal(clone.get('Connection'), 'close, keep-alive');

    const headers2 = new UserAgentHeaders();
    headers2.set('Expect', '100-continue');
    const clone2 = headers2.clone();
    assert.equal(headers2.get('Expect'), '100-continue');
    assert.equal(clone2.get('Expect'), '100-continue');
    clone2.set('Expect', 'nothing');
    assert.equal(headers2.get('Expect'), '100-continue');
    assert.equal(clone2.get('Expect'), 'nothing');
    clone2.set('Foo', 'bar');
    assert.deepEqual(headers2.toObject(), {Expect: '100-continue'});
    assert.deepEqual(clone2.toObject(), {Expect: 'nothing', Foo: 'bar'});
    const clone3 = clone2.clone();
    clone2.remove('Foo');
    assert.deepEqual(clone2.toObject(), {Expect: 'nothing'});
    assert.deepEqual(clone3.toObject(), {Expect: 'nothing', Foo: 'bar'});
  });

  await t.test('Dehop', () => {
    const fail = {
      Connection: 'fail',
      'Keep-Alive': 'fail',
      'Proxy-Authenticate': 'fail',
      'Proxy-Authorization': 'fail',
      Server: 'pass',
      TE: 'fail',
      Trailer: 'fail',
      'Transfer-Encoding': 'fail',
      Upgrade: 'fail'
    };
    const headers = new UserAgentHeaders(Object.entries(fail).flat());
    assert.deepEqual(headers.toObject(), fail);
    headers.dehop();
    assert.deepEqual(headers.toObject(), {Server: 'pass'});
  });

  await t.test('Links', () => {
    const headers = new UserAgentHeaders();

    assert.deepEqual(headers.getLinks(), {});

    headers.set('Link', '</foo>; rel=foo, </bar>; rel=foo');
    assert.deepEqual(headers.getLinks(), {foo: {link: '/foo', rel: 'foo'}});

    headers.set('Link', '</foo>; rel=foo; title=bar');
    assert.deepEqual(headers.getLinks(), {foo: {link: '/foo', rel: 'foo', title: 'bar'}});

    headers.set('Link', '<http://example.com?foo=b;,ar>; rel=next, </>; rel=root; title="foo bar"');
    assert.deepEqual(headers.getLinks(), {
      next: {link: 'http://example.com?foo=b;,ar', rel: 'next'},
      root: {link: '/', rel: 'root', title: 'foo bar'}
    });

    headers.set('Link', '</foo>');
    assert.deepEqual(headers.getLinks(), {});
    headers.set('Link', '</foo>;');
    assert.deepEqual(headers.getLinks(), {});
    headers.set('Link', '</foo>; test=failed');
    assert.deepEqual(headers.getLinks(), {});
    headers.set('Link', 'test=failed');
    assert.deepEqual(headers.getLinks(), {});

    assert.deepEqual(headers.setLinks({next: '/foo', prev: '/bar'}).toObject(), {
      Link: '</foo>; rel="next", </bar>; rel="prev"'
    });
    assert.deepEqual(headers.setLinks({next: '/foo?bar'}).toObject(), {Link: '</foo?bar>; rel="next"'});
    assert.deepEqual(headers.setLinks({next: '/foo?ba;,r'}).toObject(), {Link: '</foo?ba;,r>; rel="next"'});
  });

  await t.test('Line breaks', () => {
    const headers = new UserAgentHeaders();
    for (const value of ['a\r\nX-Injected: b', 'a\nb', 'a\rb']) {
      assert.throws(() => headers.set('X-Test', value), /Invalid characters in X-Test header/);
      assert.throws(() => headers.append('X-Test', value), /Invalid characters in X-Test header/);
    }
    assert.throws(() => headers.set('X-Test', 'a').append('X-Test', 'b\n'), /Invalid characters in X-Test header/);
    assert.equal(headers.toString(), 'X-Test: a\r\n\r\n');
  });

  await t.test('Prototype names', () => {
    const headers = new UserAgentHeaders(['constructor', 'works', '__proto__', 'too', 'toString', 'also']);
    assert.equal(headers.get('constructor'), 'works');
    assert.equal(headers.get('__proto__'), 'too');
    assert.equal(headers.get('toString'), 'also');
    assert.equal(headers.get('hasOwnProperty'), null);
  });
});
