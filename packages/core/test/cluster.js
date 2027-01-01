import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import test from 'node:test';
import Path from '@mojojs/path';

// Windows has no signals
test('Cluster', {skip: process.platform === 'win32'}, async t => {
  await t.test('Primary process stops workers', () => {
    return new Promise(resolve => {
      const testScript = Path.currentFile().sibling('support', 'js', 'cluster-app.js').toString();
      const child = spawn('node', [testScript, 'server', '-c', '-w', '2', '-l', 'http://127.0.0.1'], {
        stdio: 'pipe',
        timeout: 10000,
        killSignal: 'SIGKILL'
      });

      let stdout = '';
      let isStopping = false;
      child.stdout.on('data', data => {
        stdout += data.toString();
        if (isStopping === true || stdout.match(/available at/g)?.length !== 2) return;
        isStopping = true;
        child.kill('SIGTERM');
      });

      child.on('close', code => {
        assert.equal(code, 0, 'Process should exit with code 0');
        assert.equal(stdout.match(/Stopped primary/g)?.length, 1);
        assert.equal(stdout.match(/Stopped worker/g)?.length, 2);
        resolve();
      });
    });
  });
});
