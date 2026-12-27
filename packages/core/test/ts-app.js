import test from 'node:test';
import {app} from './support/ts/full-app/src/index.ts';

test('TypeScript app', async t => {
  const ua = await app.newTestUserAgent();
  t.after(() => ua.stop());

  await t.test('Hello World', async () => {
    (await ua.getOk('/')).statusIs(200).bodyIs('Hello TypeScript!');
  });

  await t.test('Controller', async () => {
    (await ua.getOk('/hello')).statusIs(200).bodyLike(/Hello TypeScript controller!/);
  });

  await t.test('JSON', async () => {
    (await ua.putOk('/echo/json', {json: {foo: 'works', bar: 23}})).statusIs(200).jsonIs({foo: 'works', bar: 23});
  });

  await t.test('Async iterator', async () => {
    (await ua.putOk('/echo/chunks', {body: 'Hello Mojo!'})).statusIs(200).bodyIs('Hello Mojo!');
  });

  await t.test('Form', async () => {
    (await ua.postOk('/echo/form', {form: {foo: 'works', bar: 23}})).statusIs(200).jsonIs({foo: 'works', bar: '23'});
  });

  await t.test('Context decorator', async () => {
    (await ua.getOk('/decorate/hello')).statusIs(200).bodyIs('Hello Test!');
  });
});
