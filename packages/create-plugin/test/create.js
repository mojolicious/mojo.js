import child_process from 'node:child_process';
import util from 'node:util';
import Path from '@mojojs/path';
import t from 'tap';

const execFile = util.promisify(child_process.execFile);

t.test('Create', async t => {
  const path = (await new Path('lib', 'bin.js').realpath()).toString();

  await t.test('Help', async t => {
    const {stdout, stderr} = await execFile('node', [path, '-h']);
    t.match(stdout, /Usage: APPLICATION create-plugin/s);
    t.equal(stderr, '');
  });

  await t.test('Defaults', async t => {
    const dir = await Path.tempDir();

    const {stdout, stderr} = await execFile('node', [path], {cwd: dir.toString()});
    t.match(stdout, /Generating plugin:/s);
    t.equal(stderr, '');
    t.ok(await dir.child('lib', 'mojo-plugin-myplugin.js').exists());
    t.ok(await dir.child('package.json').exists());
    t.match(await dir.child('lib', 'mojo-plugin-myplugin.js').readFile('utf8'), /export default function/s);
    t.match(await dir.child('package.json').readFile('utf8'), /@mojojs/s);
  });

  await t.test('Custom name', async t => {
    const dir = await Path.tempDir();

    const {stdout, stderr} = await execFile('node', [path, 'mojo-plugin-foo'], {cwd: dir.toString()});
    t.match(stdout, /Generating plugin:/s);
    t.equal(stderr, '');
    t.ok(await dir.child('lib', 'mojo-plugin-foo.js').exists());
    t.ok(await dir.child('package.json').exists());
    t.match(await dir.child('lib', 'mojo-plugin-foo.js').readFile('utf8'), /export default function/s);
    t.match(await dir.child('package.json').readFile('utf8'), /@mojojs/s);
  });

  await t.test('TypeScript', async t => {
    const dir = await Path.tempDir();

    const {stdout, stderr} = await execFile('node', [path, '--ts'], {cwd: dir.toString()});
    t.match(stdout, /Generating plugin:/s);
    t.equal(stderr, '');
    t.ok(await dir.child('src', 'mojo-plugin-myplugin.ts').exists());
    t.ok(await dir.child('package.json').exists());
    t.match(await dir.child('src', 'mojo-plugin-myplugin.ts').readFile('utf8'), /export default function/s);
    t.match(await dir.child('package.json').readFile('utf8'), /@mojojs/s);
  });
});
