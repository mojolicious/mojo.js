import assert from 'node:assert/strict';
import test from 'node:test';
import {util} from '../src/core.ts';
import Path from '@mojojs/path';
import {captureOutput} from '@mojojs/util';

test('Util', async t => {
  await t.test('cli*', async () => {
    const dir = await Path.tempDir();
    const cwd = process.cwd();
    process.chdir(dir.toString());

    const output = await captureOutput(async () => {
      await dir.child('package.json').writeFile('{"name": "test"}');
      await util.cliCreateDir('foo/bar');
      await util.cliCreateFile('foo/bar/yada.txt', 'it <%= test %>', {test: 'works'}, {chmod: 0o744});
      await util.cliFixPackage();
    });
    assert.match(output.toString(), /\[mkdir\].+bar/);
    assert.match(output.toString(), /\[write\].+yada\.txt/);
    assert.match(output.toString(), /\[chmod\].+yada\.txt \(744\)/);
    assert.match(output.toString(), /\[fixed\].+package\.json/);
    assert.deepEqual(await dir.child('foo', 'bar', 'yada.txt').exists(), true);
    assert.match(await dir.child('foo', 'bar', 'yada.txt').readFile('utf8'), /it works/);
    assert.deepEqual(JSON.parse(await dir.child('package.json').readFile('utf8')), {name: 'test', type: 'module'});

    const dir2 = await Path.tempDir();
    process.chdir(dir2.toString());
    const output2 = await captureOutput(async () => {
      await util.cliFixPackage();
      await util.cliFixPackage();
    });
    assert.match(output2.toString(), /\[fixed\].+package\.json/);
    assert.deepEqual(JSON.parse(await dir2.child('package.json').readFile('utf8')), {type: 'module'});

    process.chdir(cwd);
  });

  await t.test('cliFixPackage', async () => {
    const cwd = process.cwd();

    const dir = await Path.tempDir();
    process.chdir(dir.toString());
    const pkg = dir.child('package.json');

    const output = await captureOutput(async () => {
      await util.cliFixPackage({
        author: 'Somebody',
        dependencies: {foo: '1.0.0'},
        devDependencies: {bar: '1.0.0'},
        exports: './test.js',
        files: ['lib'],
        license: 'MIT',
        name: 'mojo-test',
        scripts: {test: 'prove test/*.t'},
        version: '0.0.2'
      });
    });
    assert.match(output.toString(), /\[fixed\].+package\.json/);
    assert.deepEqual(JSON.parse(await pkg.readFile('utf8')), {
      author: 'Somebody',
      dependencies: {foo: '1.0.0'},
      devDependencies: {bar: '1.0.0'},
      exports: './test.js',
      files: ['lib'],
      license: 'MIT',
      name: 'mojo-test',
      scripts: {test: 'prove test/*.t'},
      type: 'module',
      version: '0.0.2'
    });

    await pkg.rm();
    await pkg.writeFile('{"name":"yada","dependencies":{"foo":"0.0.1"},"files":["test"]}');
    const output2 = await captureOutput(async () => {
      await util.cliFixPackage({
        author: 'Somebody',
        dependencies: {foo: '2.0.0', bar: '1.0.0'},
        name: 'fail',
        files: ['lib']
      });
    });
    assert.match(output2.toString(), /\[fixed\].+package\.json/);
    assert.deepEqual(JSON.parse(await pkg.readFile('utf8')), {
      author: 'Somebody',
      dependencies: {foo: '0.0.1', bar: '1.0.0'},
      files: ['test', 'lib'],
      name: 'yada',
      type: 'module'
    });

    process.chdir(cwd);
  });

  await t.test('exceptionContext', async () => {
    const exceptionContext = util.exceptionContext;
    let result;
    try {
      throw new Error('Test');
    } catch (error) {
      result = error;
    }
    const line = 99;
    assert.deepEqual(await exceptionContext(result, {lines: 2}), {
      file: Path.currentFile().toString(),
      line,
      column: 13,
      source: [
        {
          num: line - 2,
          code: '    let result;'
        },
        {
          num: line - 1,
          code: '    try {'
        },
        {
          num: line,
          code: "      throw new Error('Test');"
        },
        {
          num: line + 1,
          code: '    } catch (error) {'
        },
        {
          num: line + 2,
          code: '      result = error;'
        }
      ]
    });

    // Message with fake stack frame
    const file = Path.currentFile().toFileURL();
    const fake = new Error(`Test\n    at fake (${file}:1:1)`);
    assert.equal((await exceptionContext(fake)).line, 134);
    fake.message = 'Changed';
    assert.deepEqual(await exceptionContext(fake), null);

    // Not a file or too large
    const stack = file => Object.assign(new Error('Test'), {stack: `Error: Test\n    at test (${file}:1:1)`});
    const dir = await Path.tempDir();
    const large = dir.child('large.js');
    await large.writeFile('x'.repeat(1048577));
    assert.deepEqual(await exceptionContext(stack(large.toFileURL())), null);
    assert.deepEqual(await exceptionContext(stack(dir.toFileURL())), null);
    assert.deepEqual(await exceptionContext(stack(dir.child('missing.js').toFileURL())), null);
    assert.deepEqual(await exceptionContext(stack('file:///%2Ffoo.js')), null);
    await large.writeFile('x'.repeat(1048576));
    assert.equal((await exceptionContext(stack(large.toFileURL()))).line, 1);
  });

  await t.test('escapePath', () => {
    assert.equal(util.escapePath('../a b/♥%2F?#[]\\'), '..%2Fa%20b%2F%E2%99%A5%252F%3F%23%5B%5D%5C');
    assert.equal(util.escapePath('../a/%2F', {slash: true}), '../a/%252F');
    assert.equal(util.escapePath('\ud800'), '%EF%BF%BD');
    assert.equal(util.escapePath(23), '23');
    assert.equal(util.escapePath("-._~!$&'()*+,;=:@"), "-._~!$&'()*+,;=:@");
  });

  await t.test('httpStatusMessages', () => {
    const messages = util.httpStatusMessages;
    assert.deepEqual(messages[200], 'OK');
    assert.deepEqual(messages[404], 'Not Found');
    assert.deepEqual(messages[418], "I'm a teapot");
    assert.deepEqual(messages[500], 'Internal Server Error');
  });

  await t.test('loadModules', async () => {
    const loadModules = util.loadModules;
    const modules = await loadModules([
      Path.currentFile().sibling('support', 'js', 'full-app', 'controllers').toString()
    ]);
    assert.ok(modules.foo != null);
    assert.ok(modules.bar != null);
    assert.ok(modules['foo/baz'] != null);
    assert.ok(modules.yada === null);
    assert.ok(modules['foo/bar'] === undefined);
    assert.ok(modules.baz === undefined);
  });

  await t.test('sleep', async () => {
    const sleep = util.sleep(1);
    assert.ok(sleep instanceof Promise);
    assert.deepEqual(await sleep, undefined);
  });
});
