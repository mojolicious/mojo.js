import assert from 'node:assert/strict';
import child_process from 'node:child_process';
import test from 'node:test';
import util from 'node:util';
import Path from '@mojojs/path';

const execFile = util.promisify(child_process.execFile);

test('Create', async t => {
  const path = (await new Path('lib', 'bin.js').realpath()).toString();

  await t.test('Help', async () => {
    const {stdout, stderr} = await execFile('node', [path, '-h']);
    assert.match(stdout, /Usage: APPLICATION create-full-app/s);
    assert.equal(stderr, '');
  });

  await t.test('Defaults', async () => {
    const dir = await Path.tempDir();

    const {stdout, stderr} = await execFile('node', [path], {cwd: dir.toString()});
    assert.match(stdout, /Generating application directory structure:/s);
    assert.equal(stderr, '');
    assert.ok(await dir.child('index.js').exists());
    assert.ok(await dir.child('package.json').exists());
    assert.match(await dir.child('index.js').readFile('utf8'), /app.start()/s);
    assert.match(await dir.child('package.json').readFile('utf8'), /@mojojs/s);
  });

  await t.test('TypeScript', async () => {
    const dir = await Path.tempDir();

    const {stdout, stderr} = await execFile('node', [path, '--ts'], {cwd: dir.toString()});
    assert.match(stdout, /Generating application directory structure:.+index.ts/s);
    assert.equal(stderr, '');
    assert.ok(await dir.child('src', 'index.ts').exists());
    assert.ok(await dir.child('package.json').exists());
    assert.match(await dir.child('src', 'index.ts').readFile('utf8'), /app.start()/s);
    assert.match(await dir.child('package.json').readFile('utf8'), /typescript/s);
  });
});
