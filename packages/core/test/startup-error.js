import {spawn} from 'node:child_process';
import Path from '@mojojs/path';
import t from 'tap';

t.test('Startup error exit code', async t => {
  await t.test('onStart error exits with code 1', t => {
    return new Promise(resolve => {
      const testScript = Path.currentFile().sibling('support', 'js', 'startup-error-app.js').toString();
      const child = spawn('node', [testScript, 'server'], {
        stdio: 'pipe',
        timeout: 10000,
        killSignal: 'SIGKILL'
      });

      let stderr = '';
      child.stderr.on('data', data => {
        stderr += data.toString();
      });

      child.on('close', code => {
        t.equal(code, 1, 'Process should exit with code 1');
        t.match(stderr, /Intentional startup error/, 'Error message should be logged');
        resolve();
      });
    });
  });

  await t.test('server:start hook error exits with code 1', t => {
    return new Promise(resolve => {
      const testScript = Path.currentFile().sibling('support', 'js', 'server-start-error-app.js').toString();
      const child = spawn('node', [testScript, 'server'], {
        stdio: 'pipe',
        timeout: 10000,
        killSignal: 'SIGKILL'
      });

      let stderr = '';
      child.stderr.on('data', data => {
        stderr += data.toString();
      });

      child.on('close', code => {
        t.equal(code, 1, 'Process should exit with code 1');
        t.match(stderr, /server:start hook error/, 'Error message should be logged');
        resolve();
      });
    });
  });
});
