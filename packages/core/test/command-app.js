import assert from 'node:assert/strict';
import test from 'node:test';
import mojo, {TestUserAgent} from '../src/core.ts';
import {app} from './support/js/command-app/index.js';
import Path from '@mojojs/path';
import {captureOutput} from '@mojojs/util';

test('Command app', async t => {
  await t.test('Command detection', () => {
    const env = process.env;
    process.env = {};

    assert.deepEqual(app.cli.detectCommand(), null);
    process.env.PATH_INFO = '/';
    assert.equal(app.cli.detectCommand(), 'cgi');
    process.env.MOJO_NO_DETECT = '1';
    assert.deepEqual(app.cli.detectCommand(), null);

    process.env = env;
  });

  await t.test('Help', async () => {
    const output = await captureOutput(async () => {
      await app.cli.start();
    });
    assert.match(output.toString(), /eval.*get.*server.*version/s);
    assert.doesNotMatch(output.toString(), /create-/s);

    const output2 = await captureOutput(async () => {
      await app.cli.start('get', '-h');
    });
    assert.match(output2.toString(), /Usage: APPLICATION get/);

    const output3 = await captureOutput(async () => {
      await app.cli.start('-h');
    });
    assert.match(output3.toString(), /eval.*get.*server.*version/s);
    assert.doesNotMatch(output3.toString(), /create-/s);

    const output4 = await captureOutput(async () => {
      await app.cli.start('--show-all');
    });
    assert.match(output4.toString(), /create-.+eval.*get.*server.*version/s);

    const output5 = await captureOutput(async () => {
      await app.cli.start('--help', '--show-all');
    });
    assert.match(output5.toString(), /create-.+eval.*get.*server.*version/s);
  });

  await t.test('Unknown command', async () => {
    const output = await captureOutput(async () => {
      await app.cli.start('does-not-exist');
    });
    assert.match(output.toString(), /Unknown command "does-not-exist", maybe you need to install it\?/s);
  });

  await t.test('Command hooks', async () => {
    const output = await captureOutput(async () => {
      await app.cli.start('hook-command-get', '/');
    });
    assert.match(
      output.toString(),
      new RegExp(
        'command:before: developmentapp:start: developmentcommand:init: development getserver:start: development' +
          'Hello Mojo!' +
          'server:stop: developmentcommand:after: developmentapp:stop: development'
      )
    );

    process.env.MOJO_COMMAND_TEST = '1';
    const output2 = await captureOutput(async () => {
      await app.cli.start();
    });
    assert.match(output2.toString(), /command:before: skip cliapp:start: development/);
    delete process.env.MOJO_COMMAND_TEST;

    process.env.MOJO_COMMAND_TEST2 = '1';
    const output3 = await captureOutput(async () => {
      await app.cli.start();
    });
    assert.match(output3.toString(), /command:init: skip cli/);
    delete process.env.MOJO_COMMAND_TEST2;
  });

  await t.test('Custom commands', async () => {
    let result;
    const output = await captureOutput(async () => {
      result = await app.cli.start('test', 'works');
    });
    assert.match(output.toString(), /Test works!/s);
    assert.deepEqual(result, undefined);
    assert.equal(app.cli.commands.test.description, 'Test description');
    assert.equal(app.cli.commands.test.usage, 'Test usage');

    const output2 = await captureOutput(async () => {
      result = await app.cli.start('another', 'works');
    });
    assert.match(output2.toString(), /Test works!/s);
    assert.deepEqual(result, undefined);
    assert.equal(app.cli.commands.another.description, 'Another test description');
    assert.equal(app.cli.commands.another.usage, 'Another test usage');
  });

  await t.test('Exception in command', async () => {
    const app = mojo({detectImport: false});

    const output = await captureOutput(async () => {
      await app.start();
    });
    assert.match(output.toString(), /eval.*get.*server.*version/s);

    app.cli.commands['dies'] = async () => {
      throw new Error('Just a test');
    };
    const logs = app.log.capture();
    const output2 = await captureOutput(async () => {
      await app.start('dies');
    });
    logs.stop();
    assert.match(logs.toString(), /error.+Just a test/);
    assert.equal(output2.toString(), '');
  });

  await t.test('eval', async () => {
    const output = await captureOutput(async () => {
      await app.cli.start('eval', '-v', '100 + 924');
    });
    assert.match(output.toString(), /1024/);
    assert.match(app.cli.commands.eval.description, /Run code against application/);
    assert.match(app.cli.commands.eval.usage, /Usage: APPLICATION eval/);

    const output2 = await captureOutput(async () => {
      await app.cli.start('eval', 'await 100 + 924');
    });
    assert.equal(output2.toString(), 'command:init: development eval');

    const output3 = await captureOutput(async () => {
      await app.cli.start('eval', '-v', 'await 100 + 924');
    });
    assert.match(output3.toString(), /1024/);

    let output4, error;
    app.addHelper('testError', () => {
      throw new Error('test error');
    });
    try {
      output4 = await captureOutput(async () => {
        await app.cli.start('eval', 'app.newMockContext().testError()');
      });
    } catch (err) {
      error = err;
    }
    assert.deepEqual(output4, undefined);
    assert.match(error.toString(), /test error/);
  });

  await t.test('repl', async () => {
    const output = await captureOutput(async () => {
      process.stdin.push('.exit\n');
      await app.cli.start('repl');
    });
    assert.match(output.toString(), /> /);
    assert.match(app.cli.commands.repl.description, /Start a repl for application/);
    assert.match(app.cli.commands.repl.usage, /Usage: APPLICATION repl/);
  });

  await t.test('get', async () => {
    const output = await captureOutput(async () => {
      await app.cli.start('get', '/');
    });
    assert.match(output.toString(), /Hello Mojo!/);
    assert.match(app.cli.commands.get.description, /Perform HTTP request/);
    assert.match(app.cli.commands.get.usage, /Usage: APPLICATION get/);

    const output2 = await captureOutput(
      async () => {
        await app.cli.start('get', '-v', '/');
      },
      {stderr: true}
    );
    assert.match(output2.toString(), /Content-Length.*Hello Mojo!/s);

    const output3 = await captureOutput(
      async () => {
        await app.cli.start('get', '-H', 'Accept: application/json', '-v', '/');
      },
      {stderr: true}
    );
    assert.match(output3.toString(), /Content-Length.*Hello Mojo!/s);

    const output4 = await captureOutput(
      async () => {
        await app.cli.start('get', '-b', 'works', '-v', '/');
      },
      {stderr: true}
    );
    assert.match(output4.toString(), /Content-Length.*Hello Mojo!/s);

    const output5 = await captureOutput(
      async () => {
        await app.cli.start('get', '-r', '-X', 'POST', '-v', '/redirect');
      },
      {stderr: true}
    );
    assert.match(output5.toString(), /Content-Length.*Hello Mojo!/s);

    const output6 = await captureOutput(
      async () => {
        await app.cli.start('get', '/index.html', 'h2');
      },
      {stderr: true}
    );
    assert.match(output6.toString(), /Second/s);
    assert.doesNotMatch(output6.toString(), /First/s);
  });

  await t.test('routes', async () => {
    const output = await captureOutput(async () => {
      await app.cli.start('routes', '-h');
    });
    assert.match(output.toString(), /Usage: APPLICATION routes/);
    assert.match(app.cli.commands.routes.description, /Show available routes/);
    assert.match(app.cli.commands.routes.usage, /Usage: APPLICATION routes/);

    const output2 = await captureOutput(async () => {
      await app.cli.start('routes');
    });
    assert.match(output2.toString(), /\/.*\*/);
    assert.match(output2.toString(), /\/foo.*GET.*foo/m);
    assert.match(output2.toString(), /\s{2}\+\/bar.*POST.*bar/m);
    assert.match(output2.toString(), /\s{2}\+\/baz.*GET.*baz/m);

    const output3 = await captureOutput(async () => {
      await app.cli.start('routes', '-v');
    });
    assert.match(output3.toString(), /\/.*\*.*\/\^\/s/);
    assert.match(output3.toString(), /\/foo.*GET.*foo.*\/\^\\\/foo\/s/m);
    assert.match(output3.toString(), /\s{2}\+\/bar.*POST.*bar.*\/\^\\\/bar\/s/m);
    assert.match(output3.toString(), /\s{2}\+\/baz.*GET.*baz.*\/\^\\\/baz\\\/\?\\\.\(html\)\$\/s/m);
  });

  await t.test('server', async () => {
    const output = await captureOutput(async () => {
      await app.cli.start('server', '-h');
    });
    assert.match(output.toString(), /Usage: APPLICATION server/);
    assert.match(app.cli.commands.server.description, /Start application with HTTP and WebSocket server/);
    assert.match(app.cli.commands.server.usage, /Usage: APPLICATION server/);

    const app2 = mojo({mode: 'production'});
    await assert.rejects(app2.cli.start('server', '-w', 'auto'), /Invalid number "auto"/);
    await assert.rejects(app2.cli.start('server', '--headers-timeout', '10s'), /Invalid number "10s"/);
    await assert.rejects(app2.cli.start('server', '--max-websocket-size', ''), /Invalid number ""/);

    // Enabled by "node --test", and would write a file for every SIGUSR2
    process.report.reportOnSignal = false;

    app2.get('/', async ctx => {
      ctx.on('finish', () => process.emit('SIGUSR2', 'SIGUSR2'));
      await ctx.render({text: 'Stopping server'});
    });
    const hookPromise = new Promise(resolve => app2.addAppHook('server:stop', () => resolve(true)));
    const intBefore = process.listenerCount('SIGINT');
    const termBefore = process.listenerCount('SIGTERM');
    const usr2Before = process.listenerCount('SIGUSR2');
    const output2 = await captureOutput(async () => {
      await app2.cli.start(
        'server',
        '--headers-timeout',
        '30000',
        '--keep-alive-timeout',
        '30000',
        '--request-timeout',
        '30000',
        '-r',
        '10',
        '-L',
        'error',
        '-l',
        'http://*'
      );
    });
    assert.equal(process.listenerCount('SIGINT'), intBefore + 1);
    assert.equal(process.listenerCount('SIGTERM'), termBefore + 1);
    assert.equal(process.listenerCount('SIGUSR2'), usr2Before + 1);
    assert.match(output2.toString(), /Web application available at http:/);
    const ua = new TestUserAgent();
    const match = output2.toString().match(/(http:\/\/.+)$/s);
    assert.notDeepEqual(match, null);
    (await ua.getOk(match[1])).statusIs(200).bodyIs('Stopping server');
    assert.deepEqual(await hookPromise, true);
    assert.equal(process.listenerCount('SIGINT'), intBefore);
    assert.equal(process.listenerCount('SIGTERM'), termBefore);
    assert.equal(process.listenerCount('SIGUSR2'), usr2Before);
  });

  await t.test('cgi', async () => {
    const env = process.env;
    process.env = {PATH_INFO: '/'};
    const output = await captureOutput(async () => {
      await app.cli.start('cgi');
    });

    assert.match(output.toString(), /Content-Type: text\/plain; charset=utf-8/);
    assert.match(output.toString(), /Status: 200 OK/);
    assert.match(output.toString(), /Content-Length: 11/);
    assert.match(output.toString(), /Hello Mojo!/);
    assert.match(app.cli.commands.cgi.description, /Start application with CGI/);
    assert.match(app.cli.commands.cgi.usage, /Usage: APPLICATION cgi/);

    process.env = {PATH_INFO: '/'};
    const output2 = await captureOutput(async () => {
      await app.cli.start();
    });
    process.env = env;

    assert.match(output2.toString(), /Content-Type: text\/plain; charset=utf-8/);
    assert.match(output2.toString(), /Status: 200 OK/);
    assert.match(output2.toString(), /Content-Length: 11/);
    assert.match(output2.toString(), /Hello Mojo!/);
  });

  await t.test('version', async () => {
    const output = await captureOutput(async () => {
      await app.cli.start('version');
    });
    assert.match(output.toString(), /mojo\.js\s+\(\d+\.\d+\.\d+(?:-(?:alpha|beta)\.\d+)?\)/);
    assert.match(app.cli.commands.version.description, /Show version/);
    assert.match(app.cli.commands.version.usage, /Usage: APPLICATION version/);
  });

  await t.test('create-lite-app', async () => {
    const dir = await Path.tempDir();

    const output = await captureOutput(async () => {
      await app.cli.start('create-lite-app', '-h');
    });
    assert.match(output.toString(), /Usage: APPLICATION create-lite-app/);
    assert.match(app.cli.commands['create-lite-app'].description, /Create single file application/);
    assert.match(app.cli.commands['create-lite-app'].usage, /Usage: APPLICATION create-lite-app/);

    const cwd = process.cwd();
    process.chdir(dir.toString());
    const file = dir.child('myapp.js');
    const output2 = await captureOutput(async () => {
      await app.cli.start('create-lite-app', 'myapp.js');
    });
    assert.match(output2.toString(), /\[write\].+myapp\.js/);
    assert.deepEqual(await file.exists(), true);
    assert.match(await file.readFile('utf8'), /import mojo from '@mojojs\/core'/);
    assert.match(output2.toString(), /\[fixed\].+package\.json/);
    assert.deepEqual(await dir.child('package.json').exists(), true);
    assert.match(await dir.child('package.json').readFile('utf8'), /@mojojs/);
    assert.equal(output2.toString().match(/\[fixed\]/g).length, 1);
    assert.match(await dir.child('package.json').readFile('utf8'), /\}\n$/);

    const output3 = await captureOutput(async () => {
      await app.cli.start('create-lite-app', 'myapp.js');
    });
    assert.match(output3.toString(), /\[exists\].+myapp\.js/);

    const file2 = dir.child('index.js');
    const output4 = await captureOutput(async () => {
      await app.cli.start('create-lite-app');
    });
    assert.match(output4.toString(), /\[write\].+index\.js/);
    assert.deepEqual(await file2.exists(), true);
    assert.match(await file2.readFile('utf8'), /import mojo from '@mojojs\/core'/);

    process.chdir(cwd);
  });

  await t.test('create-full-app', async () => {
    const dir = await Path.tempDir();

    const output = await captureOutput(async () => {
      await app.cli.start('create-full-app', '-h');
    });
    assert.match(output.toString(), /Usage: APPLICATION create-full-app/);
    assert.match(app.cli.commands['create-full-app'].description, /Create application directory structure/);
    assert.match(app.cli.commands['create-full-app'].usage, /Usage: APPLICATION create-full-app/);

    const cwd = process.cwd();
    process.chdir(dir.toString());
    const output2 = await captureOutput(async () => {
      await app.cli.start('create-full-app');
    });
    assert.match(output2.toString(), /\[write\].+config\.yml/);
    assert.deepEqual(await dir.child('config.yml').exists(), true);
    assert.match(await dir.child('config.yml').readFile('utf8'), /secrets:/);
    assert.match(output2.toString(), /\[write\].+index\.js/);
    assert.deepEqual(await dir.child('index.js').exists(), true);
    assert.match(await dir.child('index.js').readFile('utf8'), /import mojo.+from '@mojojs\/core'/);
    assert.match(output2.toString(), /\[write\].+controllers.+example\.js/);
    assert.deepEqual(await dir.child('controllers', 'example.js').exists(), true);
    assert.match(await dir.child('controllers', 'example.js').readFile('utf8'), /export default class Controller/);
    assert.match(await dir.child('controllers', 'example.js').readFile('utf8'), /async welcome\(ctx\)/);
    assert.match(output2.toString(), /\[write\].+default\.html\.tmpl/);
    assert.deepEqual(await dir.child('views', 'layouts', 'default.html.tmpl').exists(), true);
    assert.match(await dir.child('views', 'layouts', 'default.html.tmpl').readFile('utf8'), /Welcome/);
    assert.match(output2.toString(), /\[write\].+welcome\.html\.tmpl/);
    assert.deepEqual(await dir.child('views', 'example', 'welcome.html.tmpl').exists(), true);
    assert.match(await dir.child('views', 'example', 'welcome.html.tmpl').readFile('utf8'), /This page/);
    assert.match(output2.toString(), /\[write\].+test.+example\.js/);
    assert.deepEqual(await dir.child('public', 'assets').exists(), true);
    assert.deepEqual(await dir.child('public', 'index.html').exists(), true);
    assert.deepEqual(await dir.child('test', 'example.js').exists(), true);
    assert.match(await dir.child('test', 'example.js').readFile('utf8'), /getOk/);
    assert.match(output2.toString(), /\[fixed\].+package\.json/);
    assert.deepEqual(await dir.child('package.json').exists(), true);
    const pkg = JSON.parse(await dir.child('package.json').readFile('utf8'));
    assert.equal(pkg.type, 'module');
    assert.equal(typeof pkg.scripts.dev, 'string');
    assert.match(pkg.scripts.dev, /node --watch index\.js/);
    assert.equal(typeof pkg.scripts.start, 'string');
    assert.match(pkg.scripts.start, /node index\.js/);
    assert.equal(typeof pkg.scripts.test, 'string');
    assert.match(pkg.scripts.test, /node --test/);
    assert.equal(pkg.devDependencies, undefined);

    const output3 = await captureOutput(async () => {
      await app.cli.start('create-full-app');
    });
    assert.match(output3.toString(), /\[exists\].+config\.yml/);
    assert.match(output3.toString(), /\[exists\].+index\.js/);
    assert.match(output3.toString(), /\[exists\].+controllers.+example\.js/);
    assert.match(output3.toString(), /\[exists\].+default\.html\.tmpl/);
    assert.match(output3.toString(), /\[exists\].+welcome\.html\.tmpl/);
    assert.match(output3.toString(), /\[exists\].+test.+example\.js/);

    const dir2 = dir.child('ts-app');
    await dir2.mkdir();
    process.chdir(dir2.toString());
    const output4 = await captureOutput(async () => {
      await app.cli.start('create-full-app', '--ts');
    });
    assert.match(output4.toString(), /\[write\].+config\.yml/);
    assert.deepEqual(await dir2.child('config.yml').exists(), true);
    assert.match(await dir2.child('config.yml').readFile('utf8'), /secrets:/);
    assert.match(output4.toString(), /\[write\].+src.+index\.ts/);
    assert.deepEqual(await dir2.child('src', 'index.ts').exists(), true);
    assert.match(await dir2.child('src', 'index.ts').readFile('utf8'), /import mojo.+from '@mojojs\/core'/);
    assert.match(output4.toString(), /\[write\].+src.+controllers.+example\.ts/);
    assert.deepEqual(await dir2.child('src', 'controllers', 'example.ts').exists(), true);
    assert.match(
      await dir2.child('src', 'controllers', 'example.ts').readFile('utf8'),
      /export default class Controller/
    );
    assert.match(
      await dir2.child('src', 'controllers', 'example.ts').readFile('utf8'),
      /async welcome\(ctx: MojoContext\)/
    );
    assert.match(output4.toString(), /\[write\].+default\.html\.tmpl/);
    assert.deepEqual(await dir2.child('views', 'layouts', 'default.html.tmpl').exists(), true);
    assert.match(await dir2.child('views', 'layouts', 'default.html.tmpl').readFile('utf8'), /Welcome/);
    assert.match(output4.toString(), /\[write\].+welcome\.html\.tmpl/);
    assert.deepEqual(await dir2.child('views', 'example', 'welcome.html.tmpl').exists(), true);
    assert.match(await dir2.child('views', 'example', 'welcome.html.tmpl').readFile('utf8'), /This page/);
    assert.match(output4.toString(), /\[write\].+test.+example\.js/);
    assert.deepEqual(await dir2.child('test', 'example.js').exists(), true);
    assert.match(await dir2.child('test', 'example.js').readFile('utf8'), /getOk/);
    assert.match(output4.toString(), /\[write\].+tsconfig\.json/);
    assert.deepEqual(await dir2.child('tsconfig.json').exists(), true);
    const tsConfig = JSON.parse(await dir2.child('tsconfig.json').readFile('utf8'));
    assert.equal(tsConfig.compilerOptions.noEmit, true);
    assert.deepEqual(tsConfig.include, ['src/**/*']);
    assert.match(await dir2.child('tsconfig.json').readFile('utf8'), /\}\n$/);
    assert.match(output4.toString(), /\[fixed\].+package\.json/);
    assert.deepEqual(await dir2.child('package.json').exists(), true);
    const pkg2 = JSON.parse(await dir2.child('package.json').readFile('utf8'));
    assert.equal(pkg2.type, 'module');
    assert.equal(pkg2.scripts.build, undefined);
    assert.equal(pkg2.scripts.check, 'npx tsc');
    assert.equal(typeof pkg2.scripts.dev, 'string');
    assert.match(pkg2.scripts.dev, /node --watch src\/index\.ts/);
    assert.equal(typeof pkg2.scripts.start, 'string');
    assert.match(pkg2.scripts.start, /node src\/index\.ts/);
    assert.equal(typeof pkg2.scripts.test, 'string');
    assert.match(pkg2.scripts.test, /node --test/);
    assert.equal(typeof pkg2.devDependencies['@types/node'], 'string');
    assert.equal(pkg2.devDependencies['nodemon'], undefined);
    assert.equal(pkg2.devDependencies['tap'], undefined);
    assert.equal(typeof pkg2.devDependencies['typescript'], 'string');
    assert.match(pkg2.devDependencies['typescript'], /^\^\d/);
    assert.equal(pkg2.devDependencies['@typescript/native'], undefined);
    assert.equal(pkg2.devDependencies['@typescript/typescript6'], undefined);
    assert.equal(pkg2.devDependencies['@types/busboy'], undefined);

    process.chdir(cwd);
  });

  await t.test('create-plugin', async () => {
    const dir = await Path.tempDir();

    const output = await captureOutput(async () => {
      await app.cli.start('create-plugin', '-h');
    });
    assert.match(output.toString(), /Usage: APPLICATION create-plugin/);
    assert.match(app.cli.commands['create-plugin'].description, /Create plugin/);
    assert.match(app.cli.commands['create-plugin'].usage, /Usage: APPLICATION create-plugin/);

    const cwd = process.cwd();
    process.chdir(dir.toString());
    const output2 = await captureOutput(async () => {
      await app.cli.start('create-plugin');
    });
    assert.match(output2.toString(), /\[write\].+lib.+mojo-plugin-myplugin\.js/);
    assert.deepEqual(await dir.child('lib', 'mojo-plugin-myplugin.js').exists(), true);
    assert.match(
      await dir.child('lib', 'mojo-plugin-myplugin.js').readFile('utf8'),
      /export default.+Add plugin code here/s
    );
    assert.match(output2.toString(), /\[write\].+test.+basic\.js/);
    assert.deepEqual(await dir.child('test', 'basic.js').exists(), true);
    assert.match(await dir.child('test', 'basic.js').readFile('utf8'), /import mojo/);
    assert.match(output2.toString(), /\[write\].+README\.md/);
    assert.deepEqual(await dir.child('README.md').exists(), true);
    assert.match(await dir.child('README.md').readFile('utf8'), /npm install mojo-plugin-myplugin/);
    assert.match(await dir.child('README.md').readFile('utf8'), /^# mojo-plugin-myplugin\n/);
    const corePkg = JSON.parse(await Path.currentFile().dirname().sibling('package.json').readFile('utf8'));
    const nodeVersion = corePkg.engines.node.replace('>= ', '');
    assert.ok((await dir.child('README.md').readFile('utf8')).includes(`Node.js ${nodeVersion}.0 (or newer)`));
    assert.match(output2.toString(), /\[fixed\].+package\.json/);
    assert.deepEqual(await dir.child('package.json').exists(), true);
    assert.match(await dir.child('package.json').readFile('utf8'), /module/);
    const pluginPkg = JSON.parse(await dir.child('package.json').readFile('utf8'));
    assert.equal(pluginPkg.exports, './lib/mojo-plugin-myplugin.js');

    const output3 = await captureOutput(async () => {
      await app.cli.start('create-plugin');
    });
    assert.match(output3.toString(), /\[exists\].+lib.+mojo-plugin-myplugin\.js/);
    assert.match(output3.toString(), /\[exists\].+test.+basic\.js/);
    assert.match(output3.toString(), /\[exists\].+README\.md/);
    assert.match(output3.toString(), /\[fixed\].+package\.json/);

    const dir2 = dir.child('test-plugin');
    await dir2.mkdir();
    process.chdir(dir2.toString());
    const output4 = await captureOutput(async () => {
      await app.cli.start('create-plugin', 'mojo-plugin-test-helpers');
    });
    assert.match(output4.toString(), /\[write\].+lib.+mojo-plugin-test-helpers\.js/);
    assert.deepEqual(await dir2.child('lib', 'mojo-plugin-test-helpers.js').exists(), true);
    assert.match(await dir2.child('lib', 'mojo-plugin-test-helpers.js').readFile('utf8'), /export default/);
    assert.match(output4.toString(), /\[write\].+README\.md/);
    assert.deepEqual(await dir2.child('README.md').exists(), true);
    assert.match(await dir2.child('README.md').readFile('utf8'), /npm install mojo-plugin-test-helpers/);

    const dir3 = dir.child('ts-plugin');
    await dir3.mkdir();
    process.chdir(dir3.toString());
    const output5 = await captureOutput(async () => {
      await app.cli.start('create-plugin', '--ts');
    });
    assert.match(output5.toString(), /\[write\].+src.+mojo-plugin-myplugin\.ts/);
    assert.deepEqual(await dir3.child('src', 'mojo-plugin-myplugin.ts').exists(), true);
    assert.match(
      await dir3.child('src', 'mojo-plugin-myplugin.ts').readFile('utf8'),
      /export default.+app: MojoApp.+Add plugin code here/s
    );
    assert.match(output5.toString(), /\[write\].+test.+basic\.js/);
    assert.deepEqual(await dir3.child('test', 'basic.js').exists(), true);
    assert.match(await dir3.child('test', 'basic.js').readFile('utf8'), /import mojo/);
    assert.match(output5.toString(), /\[write\].+README\.md/);
    assert.deepEqual(await dir3.child('README.md').exists(), true);
    assert.match(await dir3.child('README.md').readFile('utf8'), /npm install mojo-plugin-myplugin/);
    assert.match(output5.toString(), /\[fixed\].+package\.json/);
    assert.deepEqual(await dir3.child('package.json').exists(), true);
    assert.match(await dir3.child('package.json').readFile('utf8'), /module/);
    const tsPluginPkg = JSON.parse(await dir3.child('package.json').readFile('utf8'));
    assert.equal(tsPluginPkg.exports, './lib/mojo-plugin-myplugin.js');
    assert.equal(tsPluginPkg.scripts.build, 'npx tsc');
    assert.equal(tsPluginPkg.scripts.prepublishOnly, 'npm run build');
    assert.match(await dir3.child('test', 'basic.js').readFile('utf8'), /from '\.\.\/src\/mojo-plugin-myplugin\.ts'/);
    const tsPluginConfig = JSON.parse(await dir3.child('tsconfig.json').readFile('utf8'));
    assert.equal(tsPluginConfig.compilerOptions.moduleResolution, 'nodenext');
    assert.match(await dir3.child('tsconfig.json').readFile('utf8'), /\}\n$/);

    process.chdir(cwd);
  });
});
