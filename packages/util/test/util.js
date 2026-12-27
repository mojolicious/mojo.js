import assert from 'node:assert/strict';
import test from 'node:test';
import {setTimeout} from 'node:timers/promises';
import {
  AbortError,
  AsyncHooks,
  captureOutput,
  cssUnescape,
  decodeURIComponentSafe,
  escapeRegExp,
  headerParams,
  headerQuote,
  headerUnquote,
  htmlAttrUnescape,
  htmlUnescape,
  jsonPointer,
  SafeString,
  stickyMatch,
  tablify,
  termEscape,
  urlSplit,
  xmlEscape,
  xmlUnescape
} from '../src/util.ts';

test('Util', async t => {
  await t.test('captureOutput', async () => {
    const output = await captureOutput(async () => {
      console.log('test works');
    });
    assert.match(output.toString(), /test works/);

    let output2, error;
    try {
      output2 = await captureOutput(async () => {
        throw new Error('Capture error');
      });
    } catch (err) {
      error = err;
    }
    assert.deepEqual(output2, undefined);
    assert.match(error.toString(), /Capture error/);

    const output3 = await captureOutput(
      async () => {
        process.stdout.write('works');
        process.stderr.write('too');
      },
      {stderr: true}
    );
    assert.match(output3.toString(), /workstoo/);

    // Pending output from before is not captured
    process.nextTick(() => process.stdout.write('before'));
    const output4 = await captureOutput(async () => {
      await setTimeout(1);
      process.stdout.write('works');
    });
    assert.equal(output4.toString(), 'works');
  });

  await t.test('cssUnescape', () => {
    assert.equal(cssUnescape('#\\n\\002603x'), '#☃x');
  });

  await t.test('escapeRegExp', () => {
    assert.equal(escapeRegExp('te*s?t'), 'te\\*s\\?t');
    assert.equal(escapeRegExp('\\^$.*+?()[]{}|'), '\\\\\\^\\$\\.\\*\\+\\?\\(\\)\\[\\]\\{\\}\\|');
  });

  await t.test('headerQuote', () => {
    assert.equal(headerQuote('foo; 23 "bar'), '"foo; 23 \\"bar"');
    assert.equal(headerQuote('"foo; 23 "bar"'), '"\\"foo; 23 \\"bar\\""');
  });

  await t.test('headerUnquote', () => {
    assert.equal(headerUnquote('foo"bar"'), 'foo"bar"');
    assert.equal(headerUnquote('"foo 23 \\"bar"'), 'foo 23 "bar');
    assert.equal(headerUnquote('"\\"foo 23 \\"bar\\""'), '"foo 23 "bar"');
  });

  await t.test('headerParams', () => {
    assert.deepEqual(headerParams(''), {params: {}, remainder: ''});
    assert.deepEqual(headerParams('foo=b=a=r'), {params: {foo: 'b=a=r'}, remainder: ''});
    assert.deepEqual(headerParams('a=b; c, d=e'), {params: {a: 'b'}, remainder: ', d=e'});
    assert.deepEqual(headerParams('a=b; a=c'), {params: {a: 'b'}, remainder: ''});
    assert.deepEqual(headerParams('a=b; a="c"'), {params: {a: 'b'}, remainder: ''});
    assert.deepEqual(headerParams('a=b; b="c=d"'), {params: {a: 'b', b: 'c=d'}, remainder: ''});
    assert.deepEqual(headerParams('a=b, c=d'), {params: {a: 'b'}, remainder: ', c=d'});
    assert.deepEqual(headerParams(`rel="x"; t*=UTF-8'de'a%20b`), {
      params: {rel: 'x', 't*': "UTF-8'de'a%20b"},
      remainder: ''
    });
    assert.deepEqual(headerParams('a="b\\\\\\"c"; d=e'), {params: {a: 'b\\"c', d: 'e'}, remainder: ''});
    assert.deepEqual(headerParams('a="C:\\foo"'), {params: {a: 'C:\\foo'}, remainder: ''});
    const unclosed = '"' + '\\'.repeat(100);
    assert.deepEqual(headerParams(`a=${unclosed}`), {params: {a: unclosed}, remainder: ''});
  });

  await t.test('decodeURIComponentSafe', () => {
    const decode = decodeURIComponentSafe;
    assert.deepEqual(decode('%E0%A4%A'), null);
    assert.deepEqual(decode('te%2fst'), 'te/st');
    assert.deepEqual(decode('te%2Fst'), 'te/st');
  });

  await t.test('jsonPointer (RFC 6901)', () => {
    assert.equal(jsonPointer({hello: 'world'}, '/hello'), 'world', 'right result');
    assert.deepEqual(jsonPointer({hello: 'world'}, '/bye'), undefined, 'no result');
    assert.deepEqual(jsonPointer({hello: 'world'}, '/'), undefined, 'no result');
    assert.deepEqual(jsonPointer({hello: 'world'}, '/0'), undefined, 'no result');
    assert.deepEqual(jsonPointer({hello: null}, '/hello'), null, 'right result');

    assert.deepEqual(jsonPointer([], '/0'), undefined, 'no result');
    assert.deepEqual(jsonPointer(['test', 123], '/0'), 'test', 'right result');
    assert.deepEqual(jsonPointer(['test', 123], '/1'), 123, 'right result');
    assert.deepEqual(jsonPointer('test', ''), 'test', 'right result');
    assert.deepEqual(jsonPointer('', '/0'), undefined, 'no result');
    assert.deepEqual(jsonPointer('test', '0'), null, 'no result');

    const value = {
      foo: ['bar', 'baz'],
      '': 0,
      'a/b': 1,
      'c%d': 2,
      'e^f': 3,
      'g|h': 4,
      'i\\j': 5,
      'k"l': 6,
      ' ': 7,
      'm~n': 8
    };
    assert.deepEqual(jsonPointer(value, ''), value, 'empty pointer is whole document');
    assert.deepEqual(jsonPointer(value, '/foo'), ['bar', 'baz'], '"/foo" is "["bar", "baz"]"');
    assert.deepEqual(jsonPointer(value, '/'), 0, '"/" is 0');
    assert.deepEqual(jsonPointer(value, '/a~1b'), 1, '"/a~1b" is 1');
    assert.deepEqual(jsonPointer(value, '/c%d'), 2, '"/c%d" is 2');
    assert.deepEqual(jsonPointer(value, '/e^f'), 3, '"/e^f" is 3');
    assert.deepEqual(jsonPointer(value, '/g|h'), 4, '"/g|h" is 4');
    assert.deepEqual(jsonPointer(value, '/i\\j'), 5, '"/i\\j" is 5');
    assert.deepEqual(jsonPointer(value, '/k"l'), 6, '"/k"l" is 6');
    assert.deepEqual(jsonPointer(value, '/ '), 7, '"/ " is 7');
    assert.deepEqual(jsonPointer(value, '/m~0n'), 8, '"/m~0n" is 8');
  });

  await t.test('stickyMatch', () => {
    const regex = /\s*(test\d)/y;
    const results = [];
    const sticky = {offset: 0, value: 'test1 test2 test3 test4'};
    while (sticky.value.length > sticky.offset) {
      const match = stickyMatch(sticky, regex);
      if (match === null) break;
      results.push(match[1]);
    }
    assert.deepEqual(results, ['test1', 'test2', 'test3', 'test4']);
  });

  await t.test('tablify', () => {
    assert.equal(typeof tablify, 'function');
    assert.equal(tablify([['foo']]), 'foo\n');
    assert.equal(tablify([['f\r\no o\r\n', 'bar']]), 'fo o  bar\n');
    assert.equal(tablify([['  foo', '  b a r']]), '  foo    b a r\n');
    assert.equal(
      tablify([
        ['foo', 'yada'],
        ['yada', 'yada']
      ]),
      'foo   yada\nyada  yada\n'
    );
    assert.equal(
      tablify([
        [undefined, 'yada'],
        ['yada', null]
      ]),
      '      yada\nyada  \n'
    );
    assert.equal(
      tablify([
        ['foo', 'bar', 'baz'],
        ['yada', 'yada', 'yada']
      ]),
      'foo   bar   baz\nyada  yada  yada\n'
    );
    assert.equal(
      tablify([
        ['a', '', 0],
        [0, '', 'b']
      ]),
      'a    0\n0    b\n'
    );
    assert.equal(tablify([[1, 2], [3]]), '1  2\n3\n');
    assert.equal(tablify([[1], [2, 3]]), '1\n2  3\n');
    assert.equal(tablify([[1], [], [2, 3]]), '1\n\n2  3\n');
  });

  await t.test('termEscape', () => {
    assert.equal(typeof termEscape, 'function');
    assert.equal(termEscape('Accept: */*\x0d\x0a'), 'Accept: */*\\x0d\x0a');
    assert.equal(termEscape('\t\b\r\n\f'), '\\x09\\x08\\x0d\n\\x0c');
    assert.equal(termEscape('\x00\x09\x0b\x1f\x7f\x80\x9f'), '\\x00\\x09\\x0b\\x1f\\x7f\\x80\\x9f');
  });

  await t.test('urlSplit', () => {
    assert.deepEqual(urlSplit(''), {authority: '', fragment: '', path: '', query: '', scheme: ''});

    assert.deepEqual(urlSplit('http://foo:bar@example.com:3000/test/index.html?foo=bar#test'), {
      authority: 'foo:bar@example.com:3000',
      fragment: 'test',
      path: '/test/index.html',
      query: 'foo=bar',
      scheme: 'http'
    });
    assert.deepEqual(urlSplit('http://☃.net./♥'), {
      authority: '☃.net.',
      fragment: '',
      path: '/♥',
      query: '',
      scheme: 'http'
    });
    assert.deepEqual(urlSplit('//example.com'), {
      authority: 'example.com',
      fragment: '',
      path: '',
      query: '',
      scheme: ''
    });
    assert.deepEqual(urlSplit('../index.html'), {
      authority: '',
      fragment: '',
      path: '../index.html',
      query: '',
      scheme: ''
    });
    assert.deepEqual(urlSplit('http://bücher.ch:3000/foo'), {
      authority: 'bücher.ch:3000',
      fragment: '',
      path: '/foo',
      query: '',
      scheme: 'http'
    });
    assert.deepEqual(urlSplit('http://example.com\\@mojolicious.org/foo'), {
      authority: 'example.com',
      fragment: '',
      path: '\\@mojolicious.org/foo',
      query: '',
      scheme: 'http'
    });
    assert.deepEqual(urlSplit('data:image/png;base64,helloworld123'), {
      authority: '',
      fragment: '',
      path: 'image/png;base64,helloworld123',
      query: '',
      scheme: 'data'
    });
  });

  await t.test('xmlEscape', () => {
    assert.deepEqual(xmlEscape('Hello World!'), 'Hello World!');
    assert.deepEqual(xmlEscape('привет<foo>'), 'привет&lt;foo&gt;');
    assert.deepEqual(
      xmlEscape('la<f>\nbar"baz"\'yada\n\'&lt;la'),
      'la&lt;f&gt;\nbar&quot;baz&quot;&#39;yada\n&#39;&amp;lt;la'
    );
    assert.deepEqual(xmlEscape('<p>'), '&lt;p&gt;');
    assert.deepEqual(xmlEscape(new SafeString('<p>')), '<p>');
    assert.deepEqual(xmlEscape(undefined), 'undefined');
    assert.deepEqual(xmlEscape(null), 'null');
  });

  await t.test('xmlUnescape', () => {
    assert.deepEqual(xmlUnescape('Hello World!'), 'Hello World!');
    assert.deepEqual(xmlUnescape('привет&lt;foo&gt;'), 'привет<foo>');
    assert.deepEqual(
      xmlUnescape('la&lt;f&gt;\nbar&quot;baz&quot;&#39;yada\n&#39;&amp;lt;la'),
      'la<f>\nbar"baz"\'yada\n\'&lt;la'
    );
    assert.deepEqual(xmlUnescape('&lt;p&gt;&apos;'), "<p>'");
  });

  await t.test('htmlUnescape', () => {
    assert.deepEqual(htmlUnescape('&#x3c;foo&#x3E;bar&lt;baz&gt;&#x0026;&#34;'), '<foo>bar<baz>&"');
    assert.deepEqual(htmlUnescape('foo&lt;baz&gt;&#x26;&#34;&OElig;&Foo;'), 'foo<baz>&"Œ&Foo;');
    assert.deepEqual(htmlUnescape('&#X27;hi'), "'hi");
    assert.deepEqual(htmlUnescape('foobar&apos;&lt;baz&gt;&#x26;&#34;'), 'foobar\'<baz>&"');
    assert.deepEqual(htmlUnescape('foobar'), 'foobar');
    assert.deepEqual(htmlUnescape('&constructor;&toString'), '&constructor;&toString');
  });

  await t.test('htmlUnescape (special entities)', () => {
    assert.deepEqual(htmlUnescape('foo &#x2603; &CounterClockwiseContourIntegral; bar &sup1baz'), 'foo ☃ ∳ bar ¹baz');
    assert.deepEqual(htmlUnescape('&acE;'), '∾̳');
  });

  await t.test('htmlUnescape (invalid code points)', () => {
    assert.deepEqual(htmlUnescape('&#0;'), '�');
    assert.deepEqual(htmlUnescape('&#x0;'), '�');
    assert.deepEqual(htmlUnescape('&#xD800;'), '�');
    assert.deepEqual(htmlUnescape('&#xDBFF;'), '�');
    assert.deepEqual(htmlUnescape('&#xDC00;'), '�');
    assert.deepEqual(htmlUnescape('&#xDFFF;'), '�');
    assert.deepEqual(htmlUnescape('&#55296;'), '�');
    assert.deepEqual(htmlUnescape('&#1114112;'), '�');
    assert.deepEqual(htmlUnescape('&#9999999;'), '�');
    assert.deepEqual(htmlUnescape('&#xD83D;&#xDE00;'), '��');
    assert.deepEqual(htmlUnescape('&#xD7FF;'), '퟿');
    assert.deepEqual(htmlUnescape('&#xE000;'), '');
    assert.deepEqual(htmlUnescape('&#x10FFFF;'), '\u{10FFFF}');
    assert.deepEqual(htmlUnescape('&#xFFFE;'), '￾');
  });

  await t.test('htmlUnescape (windows-1252 remap)', () => {
    assert.deepEqual(htmlUnescape('&#x80;'), '€');
    assert.deepEqual(htmlUnescape('&#128;'), '€');
    assert.deepEqual(htmlUnescape('&#0128;'), '€');
    assert.deepEqual(htmlUnescape('&#x93;'), '“');
    assert.deepEqual(htmlUnescape('&#x99;'), '™');
    assert.deepEqual(htmlUnescape('&#x9F;'), 'Ÿ');
    assert.deepEqual(htmlUnescape('&#x81;'), '\u0081');
    assert.deepEqual(htmlUnescape('&#x9D;'), '\u009D');
    assert.deepEqual(htmlUnescape('&#x7F;'), '\u007F');
    assert.deepEqual(htmlUnescape('&#xA0;'), ' ');
  });

  await t.test('htmlUnescape (relaxed)', () => {
    assert.deepEqual(htmlUnescape('&0&Ltf&amp&0oo&nbspba;&ltr'), '&0&Ltf&&0oo ba;<r');
    assert.deepEqual(htmlUnescape('&#০৩৯;&#x০৩৯;'), '&#০৩৯;&#x০৩৯;');
  });

  await t.test('htmlAttrUnescape', () => {
    assert.deepEqual(htmlAttrUnescape('/?foo&lt=bar'), '/?foo&lt=bar');
    assert.deepEqual(htmlAttrUnescape('/?f&ltoo=bar'), '/?f&ltoo=bar');
    assert.deepEqual(htmlAttrUnescape('/?f&lt-oo=bar'), '/?f<-oo=bar');
    assert.deepEqual(htmlAttrUnescape('/?foo=&lt'), '/?foo=<');
    assert.deepEqual(htmlAttrUnescape('/?f&lt;oo=bar'), '/?f<oo=bar');
    assert.deepEqual(htmlAttrUnescape('&#x27;&amp;'), "'&");
  });

  await t.test('AsyncHooks', async t => {
    await t.test('Simple hook chain', async () => {
      const hooks = new AsyncHooks();
      const results = [];

      hooks.addHook('foo', async value => {
        results.push(value + 1);
        results.push(1);
        await setTimeout(1);
        results.push(2);
      });
      hooks.addHook('foo', async value => {
        results.push(value + 2);
        results.push(3);
        await setTimeout(1);
        results.push(4);
      });
      hooks.addHook('foo', async value => {
        results.push(value + 3);
        results.push(5);
        await setTimeout(1);
        results.push(6);
      });

      await hooks.runHook('foo', 'test');
      assert.deepEqual(results, ['test1', 1, 2, 'test2', 3, 4, 'test3', 5, 6]);
    });

    await t.test('Multiple runs', async () => {
      const hooks = new AsyncHooks();
      let results = [];

      hooks.addHook('foo', async value => {
        results.push(value + 1);
        results.push(1);
      });
      hooks.addHook('foo', async value => {
        results.push(value + 2);
        results.push(2);
        await setTimeout(1);
        results.push(3);
      });

      await hooks.runHook('foo', 'first');
      assert.deepEqual(results, ['first1', 1, 'first2', 2, 3]);

      results = [];
      await hooks.runHook('foo', 'second');
      assert.deepEqual(results, ['second1', 1, 'second2', 2, 3]);

      results = [];
      await hooks.runHook('foo', 'third');
      assert.deepEqual(results, ['third1', 1, 'third2', 2, 3]);
    });

    await t.test('Interrupted chain', async () => {
      const hooks = new AsyncHooks();
      const results = [];

      hooks.addHook('foo', async value => {
        results.push(value + 1);
        results.push(1);
        await setTimeout(1);
        results.push(2);
        return false;
      });
      hooks.addHook('foo', async value => {
        results.push(value + 'fail');
      });

      assert.deepEqual(await hooks.runHook('foo', 'test'), false);
      assert.deepEqual(results, ['test1', 1, 2]);
    });

    await t.test('Not all functions are async', async () => {
      const hooks = new AsyncHooks();
      const results = [];

      hooks.addHook('foo', async value => {
        results.push(value + 1);
        results.push(1);
        await setTimeout(1);
        results.push(2);
      });
      hooks.addHook('foo', value => {
        results.push(value + 2);
        results.push(3);
      });
      hooks.addHook('foo', async value => {
        results.push(value + 3);
        results.push(4);
        await setTimeout(1);
        results.push(5);
      });

      await hooks.runHook('foo', 'test');
      assert.deepEqual(results, ['test1', 1, 2, 'test2', 3, 'test3', 4, 5]);
    });

    await t.test('Multiple values', async () => {
      const hooks = new AsyncHooks();
      const results = [];

      hooks.addHook('bar', async (first, second) => {
        results.push(first + second + 1);
        results.push(1);
        await setTimeout(1);
        results.push(2);
      });
      hooks.addHook('bar', async (first, second) => {
        results.push(first + second + 2);
        results.push(3);
        await setTimeout(1);
        results.push(4);
      });
      hooks.addHook('bar', async (first, second) => {
        results.push(first + second + 3);
        results.push(5);
        await setTimeout(1);
        results.push(6);
      });

      await hooks.runHook('bar', 'test', 123);
      assert.deepEqual(results, ['test1231', 1, 2, 'test1232', 3, 4, 'test1233', 5, 6]);
    });

    await t.test('Exception in chain', async () => {
      const hooks = new AsyncHooks();
      const results = [];

      hooks.addHook('foo', async value => {
        results.push(value + 1);
        results.push(1);
        await setTimeout(1);
        results.push(2);
        throw new Error('Test');
      });
      hooks.addHook('foo', async value => {
        results.push(value + 'fail');
      });

      let fail;
      await hooks.runHook('foo', 'test').catch(error => (fail = error));
      assert.equal(fail.message, 'Test');
      assert.deepEqual(results, ['test1', 1, 2]);
    });

    await t.test('Remove hooks', async () => {
      const hooks = new AsyncHooks();
      const results = [];

      const fn1 = async () => {
        results.push(1);
      };
      const fn2 = async () => {
        results.push(2);
      };
      const fn3 = async () => {
        results.push(3);
      };

      hooks.addHook('foo', fn1);
      hooks.addHook('foo', fn2);
      hooks.addHook('foo', fn3);

      await hooks.runHook('foo');
      assert.deepEqual(results, [1, 2, 3]);

      hooks.removeHook('foo', fn2);
      await hooks.runHook('foo');
      assert.deepEqual(results, [1, 2, 3, 1, 3]);

      hooks.removeHook('foo');
      await hooks.runHook('foo');
      assert.deepEqual(results, [1, 2, 3, 1, 3]);
    });
  });

  await t.test('AbortError', () => {
    let result;
    try {
      throw new AbortError();
    } catch (error) {
      result = error;
    }
    assert.equal(result.name, 'AbortError');
    assert.equal(result.message, 'Aborted');
  });
});
