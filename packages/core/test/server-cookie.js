import assert from 'node:assert/strict';
import test from 'node:test';
import {parseCookie, stringifyCookie} from '../src/server/cookie.ts';

test('parseCookie', () => {
  assert.deepEqual({...parseCookie('')}, {});
  assert.equal(parseCookie('a=b').constructor, undefined);
  assert.equal(parseCookie('constructor=works').constructor, 'works');
  assert.equal(parseCookie('__proto__=works')['__proto__'], 'works');
  assert.deepEqual({...parseCookie(',,,')}, {});
  assert.deepEqual({...parseCookie(',,,')}, {});
  assert.deepEqual({...parseCookie(';,;,')}, {});

  assert.deepEqual({...parseCookie('CUSTOMER=WILE_E_COYOTE')}, {CUSTOMER: 'WILE_E_COYOTE'});
  assert.deepEqual({...parseCookie('CUSTOMER="WILE_E_COYOTE"')}, {CUSTOMER: 'WILE_E_COYOTE'});
  assert.deepEqual({...parseCookie('CUSTOMER = WILE_E_COYOTE')}, {CUSTOMER: 'WILE_E_COYOTE'});
  assert.deepEqual({...parseCookie('CUSTOMER = "WILE_E_COYOTE"')}, {CUSTOMER: 'WILE_E_COYOTE'});
  assert.deepEqual({...parseCookie('  CUSTOMER  =  WILE_E_COYOTE  ')}, {CUSTOMER: 'WILE_E_COYOTE'});
  assert.deepEqual({...parseCookie('  CUSTOMER  =  "WILE_E_COYOTE"  ')}, {CUSTOMER: 'WILE_E_COYOTE'});

  assert.deepEqual(
    {...parseCookie('CUSTOMER=WILE_E_COYOTE; PART_NUMBER=ROCKET_LAUNCHER_0001; SHIPPING=FEDEX')},
    {
      CUSTOMER: 'WILE_E_COYOTE',
      PART_NUMBER: 'ROCKET_LAUNCHER_0001',
      SHIPPING: 'FEDEX'
    }
  );
  assert.deepEqual(
    {...parseCookie('CUSTOMER=WILE_E_COYOTE; PART_NUMBER="ROCKET_LAUNCHER_0001"; SHIPPING=FEDEX')},
    {
      CUSTOMER: 'WILE_E_COYOTE',
      PART_NUMBER: 'ROCKET_LAUNCHER_0001',
      SHIPPING: 'FEDEX'
    }
  );

  assert.deepEqual(
    {...parseCookie('CUSTOMER=WILE=E=COYOTE; PART_NUMBER="ROCKET=LAUNCHER=0001"; SHIPPING = FEDEX')},
    {
      CUSTOMER: 'WILE=E=COYOTE',
      PART_NUMBER: 'ROCKET=LAUNCHER=0001',
      SHIPPING: 'FEDEX'
    }
  );
  assert.deepEqual(
    {...parseCookie('CUSTOMER=WILE_E_COYOTE;;,; PART_NUMBER=ROCKET_LAUNCHER_0001; ; SHIPPING=FEDEX')},
    {
      CUSTOMER: 'WILE_E_COYOTE',
      PART_NUMBER: 'ROCKET_LAUNCHER_0001',
      SHIPPING: 'FEDEX'
    }
  );

  // Only separated by semicolons
  assert.deepEqual({...parseCookie('a=b, c=d;e = f g=h ;; i')}, {a: 'b, c=d', e: 'f g=h'});
  assert.deepEqual({...parseCookie('session=1; theme="x,session=2')}, {session: '1', theme: '"x,session=2'});
  assert.deepEqual({...parseCookie(' ; =a; ="b";')}, {});

  assert.deepEqual({...parseCookie('CUSTOMER=WILE_%2E%3A_COYOTE')}, {CUSTOMER: 'WILE_.:_COYOTE'});
});

test('stringifyCookie', () => {
  assert.equal(stringifyCookie('CUSTOMER', 'WILE_E_COYOTE'), 'CUSTOMER=WILE_E_COYOTE');
  assert.equal(stringifyCookie('CUSTOMER', 'WILE%E:COYOTE'), 'CUSTOMER=WILE%25E%3ACOYOTE');

  assert.equal(
    stringifyCookie('CUSTOMER', 'WILE_E_COYOTE', {domain: 'example.com'}),
    'CUSTOMER=WILE_E_COYOTE; Domain=example.com'
  );
  assert.equal(stringifyCookie('CUSTOMER', 'WILE_E_COYOTE', {path: '/'}), 'CUSTOMER=WILE_E_COYOTE; Path=/');
  assert.equal(stringifyCookie('CUSTOMER', 'WILE_E_COYOTE', {path: '/test'}), 'CUSTOMER=WILE_E_COYOTE; Path=/test');
  assert.equal(
    stringifyCookie('CUSTOMER', 'WILE_E_COYOTE', {domain: 'example.com', path: '/test'}),
    'CUSTOMER=WILE_E_COYOTE; Domain=example.com; Path=/test'
  );

  assert.equal(
    stringifyCookie('CUSTOMER', 'WILE_E_COYOTE', {expires: new Date(1635460478000)}),
    'CUSTOMER=WILE_E_COYOTE; Expires=Thu, 28 Oct 2021 22:34:38 GMT'
  );
  assert.equal(
    stringifyCookie('CUSTOMER', 'WILE_E_COYOTE', {maxAge: 1635460478}),
    'CUSTOMER=WILE_E_COYOTE; Max-Age=1635460478'
  );

  assert.equal(stringifyCookie('CUSTOMER', 'WILE_E_COYOTE', {sameSite: 'lax'}), 'CUSTOMER=WILE_E_COYOTE; SameSite=Lax');
  assert.equal(
    stringifyCookie('CUSTOMER', 'WILE_E_COYOTE', {sameSite: 'strict'}),
    'CUSTOMER=WILE_E_COYOTE; SameSite=Strict'
  );
  assert.equal(
    stringifyCookie('CUSTOMER', 'WILE_E_COYOTE', {sameSite: 'none'}),
    'CUSTOMER=WILE_E_COYOTE; SameSite=None'
  );
  assert.equal(
    stringifyCookie('CUSTOMER', 'WILE_E_COYOTE', {partitioned: true, secure: true}),
    'CUSTOMER=WILE_E_COYOTE; Partitioned; Secure'
  );

  assert.equal(stringifyCookie('CUSTOMER', 'WILE_E_COYOTE', {httpOnly: true}), 'CUSTOMER=WILE_E_COYOTE; HttpOnly');
  assert.equal(stringifyCookie('CUSTOMER', 'WILE_E_COYOTE', {secure: true}), 'CUSTOMER=WILE_E_COYOTE; Secure');
  assert.equal(
    stringifyCookie('CUSTOMER', 'WILE_E_COYOTE', {httpOnly: true, secure: true}),
    'CUSTOMER=WILE_E_COYOTE; HttpOnly; Secure'
  );

  assert.equal(stringifyCookie('foo', 'a; b'), 'foo=a%3B%20b');
  assert.throws(() => stringifyCookie('foo; a', 'bar'), /Invalid characters in cookie "foo; a"/);
  assert.throws(() => stringifyCookie('foo', 'bar', {domain: 'a; b'}), /Invalid characters in cookie "foo"/);
  assert.throws(() => stringifyCookie('foo', 'bar', {path: '/; b'}), /Invalid characters in cookie "foo"/);
});
