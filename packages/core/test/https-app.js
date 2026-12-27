import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import mojo from '../src/core.ts';
import {Server} from '../src/server.ts';
import Path from '@mojojs/path';

/*
 * To regenerate all required certificates run these commands (06.11.2021)
 *
 * openssl genrsa -out ca.key 4096
 * openssl req -new -sha256 -key ca.key -out ca.csr -subj "/C=US/CN=ca"
 * openssl req -x509 -days 7300 -sha256 -key ca.key -in ca.csr -out ca.crt
 *
 * openssl genrsa -out server.key 4096
 * openssl req -new -sha256 -key server.key -out server.csr -subj "/C=US/CN=localhost"
 * openssl x509 -req -days 7300 -sha256 -in server.csr -out server.crt -CA ca.crt -CAkey ca.key -CAcreateserial
 */
test('HTTPS app', async t => {
  const app = mojo();

  if (app.mode === 'development') app.log.level = 'debug';

  app.get('/', ctx => ctx.render({text: `HTTPS: ${ctx.req.isSecure}`}));

  app.get('/redirect', ctx => ctx.redirectTo('/'));

  app.get('/secure/:code', ctx => ctx.redirectTo(server.urls[0].toString(), {status: parseInt(ctx.stash.code)}));

  const cert = Path.currentFile().sibling('support', 'certs', 'server.crt').toString();
  const key = Path.currentFile().sibling('support', 'certs', 'server.key').toString();
  const server = new Server(app, {listen: [`https://127.0.0.1?cert=${cert}&key=${key}`], quiet: true});
  await server.start();
  const ua = await app.newTestUserAgent();
  t.after(() => ua.stop());

  await t.test('HTTP', async () => {
    (await ua.getOk('/')).statusIs(200).bodyIs('HTTPS: false');
  });

  await t.test('Redirect from HTTP to HTTPS with custom agent', async () => {
    ua.maxRedirects = 1;
    const agent = new http.Agent();
    (await ua.getOk('/secure/302', {agent, insecure: true})).statusIs(200).bodyIs('HTTPS: true');
    (await ua.getOk('/secure/307', {agent, insecure: true})).statusIs(200).bodyIs('HTTPS: true');

    // Could be a proxy
    class CustomAgent extends http.Agent {}
    const custom = new CustomAgent();
    await assert.rejects(ua.get('/secure/302', {agent: custom, insecure: true}), {code: 'ERR_INVALID_PROTOCOL'});
    ua.maxRedirects = 0;
  });

  ua.baseURL = server.urls[0];

  await t.test('HTTPS (self signed cert is rejected by default)', async () => {
    let result;
    try {
      await ua.get('/');
    } catch (error) {
      result = error;
    }
    assert.equal(result.code, 'UNABLE_TO_VERIFY_LEAF_SIGNATURE');
  });

  await t.test('HTTPS (self signed cert is accepted in insecure mode)', async () => {
    (await ua.getOk('/', {insecure: true})).statusIs(200).bodyIs('HTTPS: true');
  });

  await t.test('HTTPS (self signed cert is accepted with custom ca cert and server name)', async () => {
    const ca = await Path.currentFile().sibling('support', 'certs', 'ca.crt').readFile();
    (await ua.getOk('/', {ca: [ca], servername: 'localhost'})).statusIs(200).bodyIs('HTTPS: true');

    ua.maxRedirects = 1;
    (await ua.getOk('/redirect', {ca: [ca], servername: 'localhost'})).statusIs(200).bodyIs('HTTPS: true');
    ua.maxRedirects = 0;
  });

  await server.stop();

  await t.test('Built-in development certificate', async t => {
    const ua = await app.newTestUserAgent({}, {https: true});
    t.after(() => ua.stop());

    (await ua.getOk('/', {insecure: true})).statusIs(200).bodyIs('HTTPS: true');

    let result;
    try {
      await ua.get('/');
    } catch (error) {
      result = error;
    }
    assert.equal(result.code, 'DEPTH_ZERO_SELF_SIGNED_CERT');
  });
});
