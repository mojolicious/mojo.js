import type {TestContext} from 'node:test';
import assert from 'node:assert/strict';
import Path from '../../src/path.ts';

export default async function usingTests(t: TestContext): Promise<void> {
  let check = Path.currentFile();

  await t.test('dispose', () => {
    {
      using dir = Path.tempDirSync();
      check = new Path(dir.toString());
      const file = dir.child('foo.txt');
      assert.equal(file.writeFileSync('works').readFileSync('utf-8'), 'works');
      assert.deepEqual(check.existsSync(), true);
    }
    assert.deepEqual(check.existsSync(), false);
  });

  await t.test('asyncDispose', async () => {
    let check: Path;
    {
      await using dir = await Path.tempDir();
      check = new Path(dir.toString());
      const file = dir.child('foo.txt');
      assert.equal(file.writeFileSync('works too').readFileSync('utf-8'), 'works too');
      assert.deepEqual(await check.exists(), true);
    }
    assert.deepEqual(await check.exists(), false);
  });
}
