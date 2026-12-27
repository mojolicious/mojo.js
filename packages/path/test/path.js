import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import fsPromises from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import url from 'node:url';
import Path from '../src/path.ts';
import {callerTest, callerTestTwo, callerTestThree} from './support/caller.js';

test('Path', async t => {
  await t.test('Constructor', () => {
    assert.equal(new Path().toString(), process.cwd());
    assert.equal(new Path('foo', 'bar', 'baz').toString(), path.join('foo', 'bar', 'baz'));
    assert.equal(new Path('foo', 'bar').sibling('baz').toString(), path.join('foo', 'baz'));
    assert.equal('' + new Path('foo', 'bar', 'baz'), path.join('foo', 'bar', 'baz'));
    assert.deepEqual(new Path('foo', 'bar', 'baz').toArray(), path.join('foo', 'bar', 'baz').split(path.sep));
    assert.deepEqual(new Path('foo', 'bar.txt').toFileURL(), url.pathToFileURL(path.join('foo', 'bar.txt')));
    assert.deepEqual(new Path('foo', 'bar.txt').toObject(), path.parse(path.join('foo', 'bar.txt')));
  });

  await t.test('basename', () => {
    assert.equal(new Path('foo', 'bar', 'file.t').basename(), 'file.t');
    assert.equal(new Path('foo', 'bar', 'file.t').basename('.t'), 'file');
  });

  await t.test('dirname', () => {
    const dirname = path.dirname(path.join('foo', 'bar', 'file.t'));
    assert.equal(new Path('foo', 'bar', 'file.t').dirname().toString(), dirname);
  });

  await t.test('extname', () => {
    assert.equal(new Path('foo', 'bar', 'file.t').extname(), '.t');
    assert.equal(new Path('file.html.ejs').extname(), '.ejs');
  });

  await t.test('normalize', () => {
    assert.equal(
      new Path('foo', 'bar', '..', 'file.t').normalize().toString(),
      path.normalize(path.join('foo', 'bar', '..', 'file.t'))
    );
  });

  await t.test('isAbsolute', () => {
    assert.deepEqual(new Path('file.t').isAbsolute(), false);
    assert.deepEqual(new Path('/etc/passwd').isAbsolute(), true);
  });

  await t.test('realpath', async () => {
    const realPath = await fsPromises.realpath('.');
    assert.equal((await new Path('.').realpath()).toString(), realPath);
    assert.equal(new Path('.').realpathSync().toString(), realPath);
  });

  await t.test('I/O', async () => {
    const dir = await Path.tempDir();

    assert.ok(dir);
    assert.ok(await dir.stat());

    assert.deepEqual(await dir.child('test.txt').exists(), false);
    assert.deepEqual(dir.child('test.txt').existsSync(), false);
    await dir.child('test.txt').writeFile('Hello Mojo!');
    assert.deepEqual(await dir.child('test.txt').exists(), true);
    assert.deepEqual(dir.child('test.txt').existsSync(), true);
    assert.deepEqual(await dir.child('test.txt').isReadable(), true);
    assert.deepEqual(await dir.child('test.txt').isWritable(), true);
    assert.deepEqual(await dir.child('test.txt').access(Path.constants.R_OK), true);
    assert.deepEqual(dir.child('test.txt').isReadableSync(), true);
    assert.deepEqual(dir.child('test.txt').isWritableSync(), true);
    assert.deepEqual(dir.child('test.txt').accessSync(Path.constants.R_OK), true);
    assert.ok(await dir.child('test.txt').stat());

    assert.equal((await dir.child('test.txt').readFile()).toString(), 'Hello Mojo!');
    assert.equal(dir.child('test.txt').readFileSync().toString(), 'Hello Mojo!');
    assert.equal(await dir.child('test.txt').readFile('utf8'), 'Hello Mojo!');

    await dir.child('test.txt').rm();
    assert.deepEqual(await dir.child('test.txt').exists(), false);
    assert.deepEqual(await dir.child('test.txt').isReadable(), false);
    assert.deepEqual(await dir.child('test.txt').access(Path.constants.R_OK), false);
    assert.deepEqual(dir.child('test.txt').isReadableSync(), false);
    assert.deepEqual(dir.child('test.txt').accessSync(Path.constants.R_OK), false);

    const baz = dir.child('baz.txt');
    const fh = await baz.open('w');
    await fh.write('Hello ');
    await fh.write('JavaScript!');
    await fh.close();
    assert.equal(await baz.readFile('utf8'), 'Hello JavaScript!');
  });

  await t.test('I/O (append)', async () => {
    const dir = await Path.tempDir();

    const append = dir.child('append.txt').writeFileSync('Hello');
    assert.equal(await append.readFile('utf8'), 'Hello');
    assert.equal(await (await append.appendFile(' World')).readFile('utf8'), 'Hello World');
    await append.appendFile('!');
    assert.equal(await append.readFile('utf8'), 'Hello World!');

    const append2 = dir.child('append2.txt').writeFileSync('Hello');
    assert.equal(append2.readFileSync('utf8'), 'Hello');
    assert.equal(append2.appendFileSync(' World').readFileSync('utf8'), 'Hello World');
    append2.appendFileSync('!');
    assert.equal(append2.readFileSync('utf8'), 'Hello World!');

    const append3 = await dir.child('append3.txt').appendFile('i ♥ mojo.js', 'utf8');
    assert.ok(append3.existsSync());
    assert.equal(append3.readFileSync('utf8'), 'i ♥ mojo.js');

    const append4 = dir.child('append4.txt').appendFileSync('i ♥ mojo.js', 'utf8');
    assert.ok(append4.existsSync());
    assert.equal(append4.readFileSync('utf8'), 'i ♥ mojo.js');
  });

  await t.test('I/O (streams)', async () => {
    const dir = await Path.tempDir();
    const write = dir.child('test.txt').createWriteStream({encoding: 'utf8'});
    await new Promise(resolve => write.write('Hello World!', resolve));
    const read = dir.child('test.txt').createReadStream({encoding: 'utf8'});
    let str = '';
    read.on('data', chunk => {
      str = str + chunk;
    });
    await new Promise(resolve => read.once('end', resolve));
    assert.equal(str, 'Hello World!');
  });

  await t.test('I/O (lines)', async () => {
    const dir = await Path.tempDir();
    const file = dir.child('test.txt');
    await file.writeFile('foo\nbar\nI ♥ Mojolicious\n', {encoding: 'utf8'});
    const lines = [];
    for await (const line of file.lines({encoding: 'utf8'})) {
      lines.push(line);
    }
    assert.deepEqual(lines, ['foo', 'bar', 'I ♥ Mojolicious']);
  });

  await t.test('truncate', async () => {
    const dir = await Path.tempDir();

    const file = dir.child('test.txt');
    await file.writeFile('Hello World!');
    assert.equal(await file.truncate(5).then(file => file.readFile('utf8')), 'Hello');
    await file.truncate();
    assert.equal(await file.readFile('utf8'), '');

    const file2 = dir.child('test2.txt').writeFileSync('Hello World again!');
    assert.equal(file2.truncateSync(13).readFileSync('utf8'), 'Hello World a');
    assert.equal(file2.truncateSync().readFileSync('utf8'), '');
  });

  await t.test('copyFile and rename', async () => {
    const dir = await Path.tempDir();

    const oldFile = await dir.child('test.txt').writeFile('Hello Mojo!');
    assert.deepEqual(await oldFile.exists(), true);
    const newFile = dir.child('test.new');
    assert.deepEqual(await newFile.exists(), false);
    assert.deepEqual((await oldFile.copyFile(newFile)).basename(), 'test.txt');
    assert.deepEqual(await oldFile.exists(), true);
    assert.deepEqual(await newFile.exists(), true);

    await oldFile.rm();
    assert.deepEqual(await oldFile.exists(), false);
    await newFile.rename(oldFile);
    assert.deepEqual(await oldFile.exists(), true);
    assert.deepEqual(await newFile.exists(), false);
    assert.equal(await oldFile.readFile('utf8'), 'Hello Mojo!');

    oldFile.writeFileSync('Hello Mojo again!');
    assert.deepEqual(oldFile.existsSync(), true);
    assert.deepEqual(newFile.existsSync(), false);
    assert.deepEqual(oldFile.copyFileSync(newFile).basename(), 'test.txt');
    assert.deepEqual(oldFile.existsSync(), true);
    assert.deepEqual(newFile.existsSync(), true);

    oldFile.rmSync();
    assert.deepEqual(oldFile.existsSync(), false);
    newFile.renameSync(oldFile);
    assert.deepEqual(oldFile.existsSync(), true);
    assert.deepEqual(newFile.existsSync(), false);
    assert.equal(oldFile.readFileSync('utf8'), 'Hello Mojo again!');
  });

  await t.test('touch', async () => {
    const dir = await Path.tempDir();
    const file = dir.child('test.txt');
    assert.equal(await file.exists(), false);
    assert.ok(await (await file.touch()).exists());
    const future = new Date();
    future.setDate(future.getDate() + 10);
    await file.utimes(future, future);
    assert.notEqual((await (await file.touch()).stat()).mtimeMs, future.getTime());

    const dir2 = Path.tempDirSync();
    const file2 = dir2.child('test.txt');
    assert.equal(file2.existsSync(), false);
    assert.ok(file2.touchSync().existsSync());
    const future2 = new Date();
    future2.setDate(future2.getDate() + 10);
    assert.notEqual(file2.utimesSync(future2, future2).touchSync().statSync().mtimeMs, future2.getTime());
  });

  await t.test('mkdir', async () => {
    const dir = await Path.tempDir();
    const foo = dir.child('foo');
    const bar = foo.child('bar');
    await bar.mkdir({recursive: true});
    assert.ok(await bar.exists(), true);
    assert.ok(await foo.exists(), true);

    const dir2 = Path.tempDirSync();
    const foo2 = dir2.child('foo');
    const bar2 = foo2.child('bar');
    assert.ok(bar2.mkdirSync({recursive: true}).existsSync(), true);
    assert.ok(foo.existsSync(), true);
  });

  await t.test('list', async () => {
    const dir = await Path.tempDir();

    const foo = dir.child('foo');
    const bar = foo.child('bar');
    await bar.mkdir({recursive: true});
    await bar.child('one.txt').writeFile('First');
    await foo.child('two.txt').writeFile('Second');
    await foo.child('.three.txt').writeFile('Third');
    assert.ok((await dir.child('foo').stat()).isDirectory());
    assert.ok(dir.child('foo').statSync().isDirectory());
    assert.ok((await dir.child('foo', 'bar').stat()).isDirectory());
    assert.equal((await dir.child('foo', 'bar', 'one.txt').stat()).isDirectory(), false);

    const recursive = [];
    for await (const file of dir.list({recursive: true})) {
      recursive.push(file.toString());
    }
    assert.deepEqual(recursive.sort(), [bar.child('one.txt').toString(), foo.child('two.txt').toString()]);
    assert.deepEqual(dir.relative(recursive.sort()[0]).toArray(), ['foo', 'bar', 'one.txt']);

    const nonRecursive = [];
    for await (const file of foo.list()) {
      nonRecursive.push(file.toString());
    }
    assert.deepEqual(nonRecursive.sort(), [foo.child('two.txt').toString()]);

    const nonRecursiveDir = [];
    for await (const file of foo.list({dir: true, hidden: true})) {
      nonRecursiveDir.push(file.toString());
    }
    const expected = [foo.child('.three.txt').toString(), foo.child('bar').toString(), foo.child('two.txt').toString()];
    assert.deepEqual(nonRecursiveDir.sort(), expected);

    const deep = dir.child('one', 'two', 'three', 'four', 'five');
    await deep.mkdir({recursive: true});
    await deep.child('deep.txt').touch();
    const deepRecursive = [];
    for await (const file of dir.list({recursive: true, dir: true})) {
      deepRecursive.push(file.basename());
    }
    assert.deepEqual(deepRecursive.sort(), [
      'bar',
      'deep.txt',
      'five',
      'foo',
      'four',
      'one',
      'one.txt',
      'three',
      'two',
      'two.txt'
    ]);
    const threeLevels = [];
    for await (const file of dir.list({recursive: true, dir: true, maxDepth: 3})) {
      threeLevels.push(file.basename());
    }
    assert.deepEqual(threeLevels.sort(), ['bar', 'foo', 'one', 'one.txt', 'three', 'two', 'two.txt']);
    const twoLevels = [];
    for await (const file of dir.list({recursive: true, dir: true, maxDepth: 2})) {
      twoLevels.push(file.basename());
    }
    assert.deepEqual(twoLevels.sort(), ['bar', 'foo', 'one', 'two', 'two.txt']);
    const fourLevels = [];
    for await (const file of dir.list({recursive: true, dir: true, maxDepth: 4})) {
      fourLevels.push(file.basename());
    }
    assert.deepEqual(fourLevels.sort(), ['bar', 'foo', 'four', 'one', 'one.txt', 'three', 'two', 'two.txt']);
    const oneLevel = [];
    for await (const file of dir.list({recursive: true, dir: true, maxDepth: 1})) {
      oneLevel.push(file.basename());
    }
    assert.deepEqual(oneLevel.sort(), ['foo', 'one']);
    const fourLevelsNoDir = [];
    for await (const file of dir.list({recursive: true, maxDepth: 4})) {
      fourLevelsNoDir.push(file.basename());
    }
    assert.deepEqual(fourLevelsNoDir.sort(), ['one.txt', 'two.txt']);

    await bar.rm({recursive: true});
    assert.deepEqual(await bar.exists(), false);
  });

  await t.test('symlink', async () => {
    const dir = await Path.tempDir();

    const link = dir.child('test-link');
    const orig = await link
      .sibling('test')
      .mkdir()
      .then(orig => orig.symlink(link));
    await orig.child('test.txt').writeFile(Buffer.from('Hello Mojo!'));
    assert.deepEqual((await link.lstat()).isDirectory(), false);
    assert.deepEqual((await orig.stat()).isDirectory(), true);
    assert.deepEqual((await orig.lstat()).isDirectory(), true);
    assert.deepEqual(await link.child('test.txt').readFile('utf8'), 'Hello Mojo!');

    const link2 = dir.child('test-link2');
    const orig2 = link2.sibling('test2').mkdirSync().symlinkSync(link2);
    orig2.child('test2.txt').writeFileSync(Buffer.from('Hello Mojo!'));
    assert.deepEqual(link2.lstatSync().isDirectory(), false);
    assert.deepEqual(orig2.statSync().isDirectory(), true);
    assert.deepEqual(orig2.lstatSync().isDirectory(), true);
    assert.deepEqual(link2.child('test2.txt').readFileSync('utf8'), 'Hello Mojo!');
  });

  await t.test('chmod', async () => {
    const dir = await Path.tempDir();

    const file = await dir.child('test.txt').touch();
    assert.deepEqual(await file.isWritable(), true);
    assert.deepEqual(await (await file.chmod(Path.constants.O_RDONLY)).isWritable(), false);

    const file2 = dir.child('test2.txt').touchSync();
    assert.deepEqual(file2.isWritableSync(), true);
    assert.deepEqual(file2.chmodSync(Path.constants.O_RDONLY).isWritableSync(), false);
  });

  await t.test('chown', async () => {
    const dir = await Path.tempDir();

    const file = await dir.child('test.txt').touch();
    const statBefore = await file.stat();
    const statAfter = await (await file.chown(statBefore.uid, statBefore.gid)).stat();
    assert.equal(statBefore.uid, statAfter.uid);
    assert.equal(statBefore.gid, statAfter.gid);

    const file2 = dir.child('test2.txt').touchSync();
    const statBefore2 = file2.statSync();
    const statAfter2 = file2.chownSync(statBefore.uid, statBefore.gid).statSync();
    assert.equal(statBefore2.uid, statAfter2.uid);
    assert.equal(statBefore2.gid, statAfter2.gid);
  });

  await t.test('tempDir', async () => {
    const temp = await Path.tempDir();
    const dir = new Path(temp.toString());
    assert.deepEqual(await dir.exists(), true);
    assert.deepEqual(await temp.exists(), true);
    await dir.child('test.txt').writeFile('Hello Mojo!');
    assert.deepEqual(await dir.child('test.txt').exists(), true);
    assert.equal((await dir.child('test.txt').readFile()).toString(), 'Hello Mojo!');
    await temp.destroy();
    assert.deepEqual(await dir.exists(), false);
    assert.deepEqual(await temp.exists(), false);

    const temp2 = Path.tempDirSync();
    const dir2 = new Path(temp2.toString());
    assert.deepEqual(dir2.existsSync(), true);
    assert.deepEqual(temp2.existsSync(), true);
    dir2.child('test.txt').writeFileSync('Hello Mojo!');
    assert.deepEqual(dir2.child('test.txt').existsSync(), true);
    assert.equal(dir2.child('test.txt').readFileSync().toString(), 'Hello Mojo!');
    temp2.destroySync();
    assert.deepEqual(dir2.existsSync(), false);
    assert.deepEqual(temp2.existsSync(), false);

    const temp3 = await Path.tempDir();
    const temp4 = await Path.tempDir({dir: temp3, name: 'mojo-'});
    assert.equal(temp4.dirname().toString(), temp3.toString());
    assert.match(temp4.basename(), /^mojo-/);
    assert.deepEqual(await temp3.exists(), true);
    assert.deepEqual(await temp4.exists(), true);
    await temp4.child('test.txt').writeFile('Hello Mojo!');
    assert.deepEqual(await temp4.child('test.txt').exists(), true);
    assert.equal((await temp4.child('test.txt').readFile()).toString(), 'Hello Mojo!');
    await temp3.destroy();
    assert.deepEqual(await temp3.exists(), false);
    assert.deepEqual(await temp4.exists(), false);

    const temp5 = Path.tempDirSync();
    const temp6 = Path.tempDirSync({dir: temp5, name: 'mojo-'});
    assert.equal(temp6.dirname().toString(), temp5.toString());
    assert.match(temp6.basename(), /^mojo-/);
    assert.deepEqual(temp5.existsSync(), true);
    assert.deepEqual(temp6.existsSync(), true);
    temp6.child('test.txt').writeFileSync('Hello Mojo!');
    assert.deepEqual(temp6.child('test.txt').existsSync(), true);
    assert.equal(temp6.child('test.txt').readFileSync().toString(), 'Hello Mojo!');
    temp5.destroySync();
    assert.deepEqual(temp5.existsSync(), false);
    assert.deepEqual(temp6.existsSync(), false);

    // Explicit resource management (without "using" syntax)
    const temp7 = Path.tempDirSync();
    assert.deepEqual(temp7.existsSync(), true);
    temp7[Symbol.dispose]();
    assert.deepEqual(temp7.existsSync(), false);
    const temp8 = await Path.tempDir();
    assert.deepEqual(await temp8.exists(), true);
    await temp8[Symbol.asyncDispose]();
    assert.deepEqual(await temp8.exists(), false);
  });

  await t.test('tempFile', async t => {
    await t.test('Create and destroy', async () => {
      const file = await Path.tempFile();
      assert.match(file.basename(), /^node-/);
      assert.equal(await file.readFile('utf8'), '');
      await file.writeFile('Hello Mojo!');
      assert.equal(await file.readFile('utf8'), 'Hello Mojo!');
      await file.destroy();
      assert.equal(await file.exists(), false);

      const file2 = Path.tempFileSync();
      assert.match(file2.basename(), /^node-/);
      assert.equal(file2.readFileSync('utf8'), '');
      file2.writeFileSync('Hello Mojo!');
      assert.equal(file2.readFileSync('utf8'), 'Hello Mojo!');
      file2.destroySync();
      assert.equal(file2.existsSync(), false);
    });

    await t.test('Default directory', async () => {
      const dir = (await Path.tempDir()).dirname().toString();
      assert.equal((await Path.tempFile()).dirname().toString(), dir);
      assert.equal(Path.tempFileSync().dirname().toString(), dir);
    });

    await t.test('Directory and name prefix', async () => {
      const dir = await Path.tempDir();
      const file = await Path.tempFile({dir, name: 'mojo-'});
      assert.equal(file.dirname().toString(), dir.toString());
      assert.match(file.basename(), /^mojo-/);
      const file2 = Path.tempFileSync({dir, name: 'mojo-'});
      assert.equal(file2.dirname().toString(), dir.toString());
      assert.match(file2.basename(), /^mojo-/);
      assert.notEqual(file.toString(), file2.toString());

      const file3 = await Path.tempFile({dir, name: ''});
      assert.equal(file3.dirname().toString(), dir.toString());
    });

    await t.test('Relative directory', async () => {
      const dir = await Path.tempDir();
      const cwd = process.cwd();
      process.chdir(dir.toString());
      let file, file2;
      try {
        file = await Path.tempFile({dir: new Path('.')});
        file2 = Path.tempFileSync({dir: new Path('.')});
      } finally {
        process.chdir(cwd);
      }
      assert.equal(file.isAbsolute(), true);
      assert.equal(file2.isAbsolute(), true);
      await file.destroy();
      file2.destroySync();
      assert.deepEqual(await fsPromises.readdir(dir.toString()), []);
    });

    await t.test('Missing directory', async () => {
      const dir = (await Path.tempDir()).child('missing');
      await assert.rejects(Path.tempFile({dir}), {code: 'ENOENT'});
      assert.throws(() => Path.tempFileSync({dir}), {code: 'ENOENT'});
    });

    await t.test('Permissions', {skip: process.platform === 'win32'}, async () => {
      const file = await Path.tempFile();
      assert.equal((await file.stat()).mode & 0o077, 0);
      assert.equal(Path.tempFileSync().statSync().mode & 0o077, 0);
    });

    await t.test('Explicit resource management', async () => {
      const file = Path.tempFileSync();
      file[Symbol.dispose]();
      assert.equal(file.existsSync(), false);
      const file2 = await Path.tempFile();
      await file2[Symbol.asyncDispose]();
      assert.equal(await file2.exists(), false);
    });

    await t.test('Removed when the process ends', async () => {
      const dir = await Path.tempDir();
      const script = `
        const {default: Path} = await import(process.argv[1]);
        const dir = new Path(process.argv[2]);
        const files = [await Path.tempFile({dir}), Path.tempFileSync({dir})];
        console.log(files.map(file => file.existsSync()).join());
      `;
      const module = new URL('../src/path.ts', import.meta.url).href;
      const args = ['--input-type=module', '--eval', script, module, dir.toString()];
      assert.equal(execFileSync(process.execPath, args, {encoding: 'utf8'}), 'true,true\n');
      assert.deepEqual(await fsPromises.readdir(dir.toString()), []);
    });
  });

  await t.test('callerFile', async () => {
    assert.deepEqual((await callerTest().realpath()).toString(), (await Path.currentFile().realpath()).toString());
    assert.deepEqual(
      (await callerTestTwo().realpath()).toString(),
      (await Path.currentFile().dirname().child('support', 'caller.js').realpath()).toString()
    );
    assert.deepEqual(
      (await callerTestThree().realpath()).toString(),
      (await Path.currentFile().dirname().child('support', 'caller.js').realpath()).toString()
    );
  });
});
