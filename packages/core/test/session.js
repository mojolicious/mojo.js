import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';

test('Session', async t => {
  let calls = 0;
  let fail = false;
  const {scrypt} = crypto;
  t.mock.method(crypto, 'scrypt', (...args) => {
    calls++;
    if (fail === true) {
      fail = false;
      return args[args.length - 1](new Error('Temporary failure'));
    }
    return scrypt(...args);
  });
  const {Session} = await import('../src/session.ts');

  await t.test('Keys are only derived once per secret', async () => {
    const encrypted = await Promise.all([1, 2, 3].map(n => Session.encrypt('s3cret', `value ${n}`)));
    assert.equal(await Session.decrypt(['s3cret'], encrypted[0]), 'value 1');
    assert.equal(await Session.decrypt(['s3cret'], encrypted[2]), 'value 3');
    assert.equal(calls, 1);

    assert.equal(await Session.decrypt(['other', 's3cret'], encrypted[1]), 'value 2');
    assert.equal(await Session.decrypt(['other'], encrypted[1]), null);
    assert.equal(calls, 2);
  });

  await t.test('Bound to a name', async () => {
    const encrypted = await Session.encrypt('s3cret', 'value', 'foo');
    assert.equal(await Session.decrypt(['s3cret'], encrypted, 'foo'), 'value');
    assert.equal(await Session.decrypt(['s3cret'], encrypted, 'bar'), null);
    assert.equal(await Session.decrypt(['s3cret'], encrypted), null);
  });

  await t.test('Failures are not cached', async () => {
    fail = true;
    await assert.rejects(Session.encrypt('another', 'value'), /Temporary failure/);
    const encrypted = await Session.encrypt('another', 'value');
    assert.equal(await Session.decrypt(['another'], encrypted), 'value');
    assert.equal(calls, 4);
  });
});
