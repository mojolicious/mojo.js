import assert from 'node:assert/strict';
import {Stream} from 'node:stream';
import test from 'node:test';
import mojo, {CGI} from '../src/core.ts';
import * as util from '../src/util.ts';
import {captureOutput} from '@mojojs/util';

test('CGI', async t => {
  const app = mojo({mode: 'production'});

  app.config.serverHooks = 'works';

  const serverHooks = [];
  app.addAppHook('server:start', async app => {
    await util.sleep(1);
    serverHooks.push(`start: ${app.config.serverHooks}`);
  });
  app.addAppHook('server:stop', async app => {
    await util.sleep(1);
    serverHooks.push(`stop: ${app.config.serverHooks}`);
  });

  app.addContextHook('dispatch:before', async ctx => {
    ctx.res.set('X-Name', ctx.backend.name);
  });

  app.get('/', ctx => ctx.render({text: 'Hello World!'}));

  app.get('/redirect', ctx => ctx.redirectTo('/'));

  app.get('/stream', async ctx => {
    await ctx.res.length(13).send(Stream.Readable.from(['Hello', ' Stream!']));
  });

  await t.test('Minimal request', async () => {
    const env = process.env;
    process.env = {PATH_INFO: '/'};

    const output = await captureOutput(
      async () => {
        await new CGI(app).run();
      },
      {stderr: true, stdout: true}
    );

    process.env = env;

    assert.deepEqual(serverHooks, ['start: works', 'stop: works']);
    assert.match(output.toString(), /Content-Length: 12/);
    assert.match(output.toString(), /Content-Type: text\/plain; charset=utf-8/);
    assert.match(output.toString(), /X-Name: cgi/);
    assert.match(output.toString(), /Status: 200 OK/);
    assert.match(output.toString(), /Hello World!/);
  });

  await t.test('Empty environment', async () => {
    const env = process.env;
    process.env = {};

    const output = await captureOutput(
      async () => {
        await new CGI(app).run();
      },
      {stderr: true, stdout: true}
    );

    process.env = env;

    assert.match(output.toString(), /Content-Length: 12/);
    assert.match(output.toString(), /Content-Type: text\/plain; charset=utf-8/);
    assert.match(output.toString(), /Status: 200 OK/);
    assert.match(output.toString(), /Hello World!/);
  });

  await t.test('Stream response', async () => {
    const env = process.env;
    process.env = {PATH_INFO: '/stream'};

    const output = await captureOutput(
      async () => {
        await new CGI(app).run();
      },
      {stderr: true, stdout: true}
    );

    process.env = env;

    assert.match(output.toString(), /Content-Length: 13/);
    assert.match(output.toString(), /Status: 200 OK/);
    assert.match(output.toString(), /Hello Stream!/);
  });

  await t.test('Not found', async () => {
    const env = process.env;
    process.env = {PATH_INFO: '/missing'};

    const output = await captureOutput(
      async () => {
        await new CGI(app).run();
      },
      {stderr: true, stdout: true}
    );

    process.env = env;

    assert.match(output.toString(), /Status: 404 Not Found.+Page Not Found/s);
  });

  await t.test('Response without body', async () => {
    const env = process.env;
    process.env = {HTTP_HOST: 'example.com', PATH_INFO: '/redirect'};

    const output = await captureOutput(
      async () => {
        await new CGI(app).run();
      },
      {stderr: true, stdout: true}
    );

    process.env = env;

    assert.match(output.toString(), /Status: 302 Found/);
    assert.match(output.toString(), /Location: http:\/\/example.com\//);
    assert.match(output.toString(), /\r\n\r\n$/);
  });

  await t.test('Dot segments', async () => {
    const env = process.env;
    process.env = {PATH_INFO: '/foo/../stream'};

    const output = await captureOutput(
      async () => {
        await new CGI(app).run();
      },
      {stderr: true, stdout: true}
    );

    process.env = env;

    assert.match(output.toString(), /Status: 400 Bad Request/);
  });

  await t.test('Parse CGI environment variables (decoded PATH_INFO)', () => {
    for (const SCRIPT_NAME of ['', '/app']) {
      const req = CGI.envToRequest(
        {PATH_INFO: '/bär/%61dmin/foo%2Fbar?a=b', QUERY_STRING: 'c=d', SCRIPT_NAME},
        Stream.Readable.from([])
      );
      assert.equal(req.path, '/bär/%61dmin/foo%2Fbar?a=b');
      assert.equal(req.url, '/b%C3%A4r/%2561dmin/foo%252Fbar%3Fa=b?c=d');
      assert.deepEqual(req.query.toObject(), {c: 'd'});
    }
  });

  await t.test('Parse Lighttpd CGI environment variables', async () => {
    const res = CGI.envToRequest(
      {
        HTTP_CONTENT_LENGTH: '11',
        HTTP_DNT: '1',
        PATH_INFO: '/te+st/index.cgi/foo/bar',
        QUERY_STRING: 'lalala=23&bar=baz',
        REQUEST_METHOD: 'POST',
        SCRIPT_NAME: '/te+st/index.cgi',
        HTTP_HOST: 'localhost:8080',
        SERVER_PROTOCOL: 'HTTP/1.0'
      },
      Stream.Readable.from(['Hello', ' World'])
    );

    assert.equal(res.method, 'POST');
    assert.equal(res.url, '/foo/bar?lalala=23&bar=baz');
    assert.equal(res.baseURL, 'http://localhost:8080');
    assert.equal(res.get('Content-Length'), '11');
    assert.equal(res.get('DNT'), '1');
    assert.equal(await res.text(), 'Hello World');
  });

  await t.test('Parse PSGI like environment variables (SCRIPT_NAME prefix already removed)', async () => {
    const res = CGI.envToRequest(
      {
        PATH_INFO: '/app/admin',
        REQUEST_METHOD: 'GET',
        REQUEST_URI: '/app/app/admin?foo=bar',
        QUERY_STRING: 'foo=bar',
        SCRIPT_NAME: '/app',
        HTTP_HOST: 'localhost:8080',
        SERVER_PROTOCOL: 'HTTP/1.1'
      },
      Stream.Readable.from([])
    );
    assert.equal(res.method, 'GET');
    assert.equal(res.url, '/app/admin?foo=bar');

    const res2 = CGI.envToRequest(
      {
        PATH_INFO: '/appadmin',
        REQUEST_METHOD: 'GET',
        REQUEST_URI: '/app/appadmin',
        SCRIPT_NAME: '/app',
        HTTP_HOST: 'localhost:8080',
        SERVER_PROTOCOL: 'HTTP/1.1'
      },
      Stream.Readable.from([])
    );
    assert.equal(res2.url, '/appadmin');

    const res3 = CGI.envToRequest(
      {PATH_INFO: '/app/admin', REQUEST_URI: '/app//app/admin', SCRIPT_NAME: '/app', HTTP_HOST: 'localhost:8080'},
      Stream.Readable.from([])
    );
    assert.equal(res3.url, '/app/admin');

    const res4 = CGI.envToRequest(
      {PATH_INFO: '/app/admin', REQUEST_URI: '/app/admin?a=b', SCRIPT_NAME: '/app', HTTP_HOST: 'localhost:8080'},
      Stream.Readable.from([])
    );
    assert.equal(res4.url, '/admin');
  });

  await t.test('Parse CGI environment variables (SCRIPT_NAME prefix without segment boundary)', async () => {
    const res = CGI.envToRequest(
      {
        PATH_INFO: '/appadmin',
        REQUEST_METHOD: 'GET',
        SCRIPT_NAME: '/app',
        HTTP_HOST: 'localhost:8080',
        SERVER_PROTOCOL: 'HTTP/1.1'
      },
      Stream.Readable.from([])
    );
    assert.equal(res.url, '/appadmin');

    const res2 = CGI.envToRequest(
      {PATH_INFO: '/app', REQUEST_METHOD: 'GET', SCRIPT_NAME: '/app/', HTTP_HOST: 'localhost:8080'},
      Stream.Readable.from([])
    );
    assert.equal(res2.url, '/');
  });

  await t.test('Parse Apache CGI environment variables with basic authentication', async () => {
    const res = CGI.envToRequest(
      {
        CONTENT_LENGTH: '11',
        HTTP_Authorization: 'Basic QWxhZGRpbjpvcGVuIHNlc2FtZQ==',
        HTTP_Proxy_Authorization: 'Basic QWxhZGRpbjpvcGVuIHNlc2FtZQ==',
        CONTENT_TYPE: 'application/x-www-form-urlencoded',
        HTTP_DNT: '1',
        PATH_INFO: '/test/index.cgi/foo/bar',
        QUERY_STRING: 'lalala=23&bar=baz',
        REQUEST_METHOD: 'PATCH',
        SCRIPT_NAME: '/test/index.cgi',
        HTTP_HOST: 'localhost:8080',
        SERVER_PROTOCOL: 'HTTP/1.0'
      },
      Stream.Readable.from(['hello=world'])
    );

    assert.equal(res.method, 'PATCH');
    assert.equal(res.url, '/foo/bar?lalala=23&bar=baz');
    assert.equal(res.baseURL, 'http://localhost:8080');
    assert.equal(res.userinfo, 'Aladdin:open sesame');
    assert.equal(res.get('Content-Length'), '11');
    assert.equal(res.get('DNT'), '1');
    assert.equal(res.query.get('lalala'), '23');
    assert.equal(res.query.get('bar'), 'baz');
    assert.equal((await res.form()).get('hello'), 'world');
  });

  await t.test('Basic authentication edge cases', async () => {
    const auth = value =>
      CGI.envToRequest({HTTP_AUTHORIZATION: value, HTTP_HOST: 'localhost'}, Stream.Readable.from([])).userinfo;
    assert.equal(auth('basic QWxhZGRpbjpvcGVuIHNlc2FtZQ=='), 'Aladdin:open sesame');
    assert.equal(auth('BASIC  QWxhZGRpbjpvcGVuIHNlc2FtZQ=='), 'Aladdin:open sesame');
    assert.equal(auth('Foo Basic QWxhZGRpbjpvcGVuIHNlc2FtZQ=='), null);
    assert.equal(auth('Bearer QWxhZGRpbjpvcGVuIHNlc2FtZQ=='), null);
  });

  await t.test('Multipart part limit', async () => {
    const multipart = (count, filename = '') => {
      let body = '';
      for (let i = 0; i < count; i++) {
        body += `--x\r\nContent-Disposition: form-data; name="f${i}"${filename}\r\n\r\n${i}\r\n`;
      }
      return CGI.envToRequest(
        {CONTENT_TYPE: 'multipart/form-data; boundary=x', HTTP_HOST: 'localhost', REQUEST_METHOD: 'POST'},
        Stream.Readable.from([body + '--x--\r\n'])
      );
    };
    const upload = async count => {
      let files = 0;
      for await (const {file} of multipart(count, '; filename="a.txt"').files()) {
        file.resume();
        files++;
      }
      return files;
    };

    assert.equal((await multipart(1000).form()).get('f999'), '999');
    await assert.rejects(multipart(1001).form(), {status: 413});
    assert.equal(await upload(1000), 1000);
    await assert.rejects(upload(1001), {status: 413, message: 'Maximum number of parts exceeded'});

    assert.equal((await multipart(1100).form({limits: {parts: 2000}})).get('f1099'), '1099');
    assert.equal((await multipart(2).form({limits: {fields: 2}})).get('f1'), '1');
    await assert.rejects(multipart(3).form({limits: {fields: 2}}), {
      status: 413,
      message: 'Maximum number of parameters exceeded'
    });
  });

  await t.test('Form with files that are not used', async () => {
    const file = '--x\r\nContent-Disposition: form-data; name="a"; filename="a.txt"\r\n\r\nb\r\n';
    const field = '--x\r\nContent-Disposition: form-data; name="c"\r\n\r\nd\r\n';
    const request = body =>
      CGI.envToRequest(
        {CONTENT_TYPE: 'multipart/form-data; boundary=x', HTTP_HOST: 'localhost', REQUEST_METHOD: 'POST'},
        Stream.Readable.from([body])
      );

    assert.deepEqual((await request(file + field + '--x--\r\n').form()).toObject(), {c: 'd'});
    await assert.rejects(request(file.repeat(3) + '--x--\r\n').form({limits: {parts: 2}}), {status: 413});
    await assert.rejects(request(file.slice(0, -2)).form(), /Unexpected end of form/);
  });

  await t.test('Truncated files', async () => {
    const upload = async fn => {
      const req = CGI.envToRequest(
        {CONTENT_TYPE: 'multipart/form-data; boundary=x', HTTP_HOST: 'localhost', REQUEST_METHOD: 'POST'},
        Stream.Readable.from(['--x\r\nContent-Disposition: form-data; name="a"; filename="a.txt"\r\n\r\nb'])
      );
      for await (const {file} of req.files()) await fn(file);
    };

    // Read, ignored, and read after the error
    await assert.rejects(
      upload(file => file.toArray()),
      /Unexpected end of form/
    );
    await assert.rejects(
      upload(file => file.resume()),
      /Unexpected end of form/
    );
    await assert.rejects(
      upload(async file => {
        await util.sleep(10);
        await file.toArray();
      }),
      /Unexpected end of form/
    );
  });

  await t.test('Unknown upload options', async () => {
    const body = '--x\r\nContent-Disposition: form-data; name="a"; filename="/b/c.txt"\r\n\r\nd\r\n--x--\r\n';
    const req = CGI.envToRequest(
      {CONTENT_TYPE: 'multipart/form-data; boundary=x', HTTP_HOST: 'localhost', REQUEST_METHOD: 'POST'},
      Stream.Readable.from([body])
    );
    const names = [];
    for await (const {file, filename} of req.files({preservePath: true})) {
      file.resume();
      names.push(filename);
    }
    assert.deepEqual(names, ['c.txt']);
  });

  await t.test('Invalid YAML', async () => {
    const req = CGI.envToRequest({HTTP_HOST: 'localhost', REQUEST_METHOD: 'POST'}, Stream.Readable.from(['a: [1']));
    await assert.rejects(req.yaml(), {name: 'SyntaxError'});
  });

  await t.test('Form parameter limit', async () => {
    const form = count =>
      CGI.envToRequest(
        {CONTENT_TYPE: 'application/x-www-form-urlencoded', HTTP_HOST: 'localhost', REQUEST_METHOD: 'POST'},
        Stream.Readable.from([Array.from({length: count}, (_, i) => `f${i}=${i}`).join('&')])
      );
    assert.equal((await form(1000).form()).get('f999'), '999');
    await assert.rejects(form(1001).form(), {status: 413, message: 'Maximum number of parameters exceeded'});
    assert.equal((await form(1100).form({limits: {fields: 2000}})).get('f1099'), '1099');
    await assert.rejects(form(3).form({limits: {fields: 2}}), {status: 413});
  });

  await t.test('Form charset', async () => {
    const request = (type, body) =>
      CGI.envToRequest(
        {CONTENT_TYPE: type, HTTP_HOST: 'localhost', REQUEST_METHOD: 'POST'},
        Stream.Readable.from([Buffer.from(body)])
      );
    const form = charset => request(`application/x-www-form-urlencoded; charset=${charset}`, 'a=%FC&b=&c=d');
    const multipart = charset =>
      request(
        'multipart/form-data; boundary=x',
        '--x\r\nContent-Disposition: form-data; name="a"\r\n' +
          `Content-Type: text/plain; charset=${charset}\r\n\r\nb\r\n--x--\r\n`
      );

    assert.deepEqual((await form('iso-8859-1').form()).toObject(), {a: 'ü', b: '', c: 'd'});
    await assert.rejects(form('unknown').form(), {status: 415, message: 'Unsupported charset'});

    assert.deepEqual((await multipart('utf-8').form()).toObject(), {a: 'b'});
    await assert.rejects(multipart('unknown').form(), {status: 415, message: 'Unsupported charset'});
  });

  await t.test('Path starting with two slashes', () => {
    const req = CGI.envToRequest({PATH_INFO: '//example.com/foo', QUERY_STRING: 'a=b'}, process.stdin);
    assert.equal(req.path, '//example.com/foo');
    assert.equal(req.query.get('a'), 'b');
  });

  await t.test('Parse Apache 2.2.11 CGI environment variables (HTTPS=ON)', () => {
    const res = CGI.envToRequest(
      {
        CONTENT_LENGTH: '11',
        CONTENT_TYPE: 'application/x-www-form-urlencoded',
        PATH_INFO: '/foo/bar',
        QUERY_STRING: '',
        REQUEST_METHOD: 'GET',
        SCRIPT_NAME: '/test/index.cgi',
        HTTP_HOST: 'localhost',
        HTTPS: 'ON',
        SERVER_PROTOCOL: 'HTTP/1.0'
      },
      process.stdin
    );

    assert.equal(res.method, 'GET');
    assert.equal(res.url, '/foo/bar');
    assert.equal(res.baseURL, 'https://localhost');
    assert.equal(res.get('Content-Length'), '11');
  });

  await t.test('Parse Apache 2.2.11 CGI environment variables (trailing slash)', () => {
    const res = CGI.envToRequest(
      {
        CONTENT_LENGTH: '11',
        CONTENT_TYPE: 'application/x-www-form-urlencoded',
        PATH_INFO: '/foo/bar/',
        QUERY_STRING: '',
        REQUEST_METHOD: 'GET',
        SCRIPT_NAME: '/test/index.cgi',
        HTTP_HOST: 'localhost',
        SERVER_PROTOCOL: 'HTTP/1.0'
      },
      process.stdin
    );

    assert.equal(res.method, 'GET');
    assert.equal(res.url, '/foo/bar/');
    assert.equal(res.baseURL, 'http://localhost');
    assert.equal(res.get('Content-Length'), '11');
  });

  await t.test('Parse IIS 7.5 like CGI environment (HTTPS=off)', () => {
    const res = CGI.envToRequest(
      {
        CONTENT_LENGTH: '0',
        PATH_INFO: '/index.pl/',
        SERVER_SOFTWARE: 'Microsoft-IIS/7.5',
        QUERY_STRING: '',
        REQUEST_METHOD: 'GET',
        SCRIPT_NAME: '/index.pl',
        HTTP_HOST: 'test',
        HTTPS: 'off',
        SERVER_PROTOCOL: 'HTTP/1.1'
      },
      process.stdin
    );

    assert.equal(res.method, 'GET');
    assert.equal(res.url, '/');
    assert.equal(res.baseURL, 'http://test');
    assert.equal(res.get('Content-Length'), '0');
  });

  await t.test('Middleware', async () => {
    const app = mojo({mode: 'production'});
    app.log.level = 'fatal';
    app.middleware((req, res, next) => next());
    app.get('/', ctx => ctx.render({text: 'Not protected!'}));

    const env = process.env;
    process.env = {PATH_INFO: '/'};

    const output = await captureOutput(
      async () => {
        await new CGI(app).run();
      },
      {stderr: true, stdout: true}
    );

    process.env = env;

    assert.match(output.toString(), /Status: 500 Internal Server Error/);
    assert.doesNotMatch(output.toString(), /Not protected!/);
  });
});
