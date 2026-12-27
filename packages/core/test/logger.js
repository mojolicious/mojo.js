import assert from 'node:assert/strict';
import {PassThrough} from 'node:stream';
import test from 'node:test';
import {Logger} from '../src/core.ts';
import {sleep} from '../src/util.ts';
import Path from '@mojojs/path';
import {captureOutput} from '@mojojs/util';

test('Logger', async t => {
  const dir = await Path.tempDir();

  await t.test('Defaults', () => {
    const logger = new Logger();
    assert.equal(logger.level, 'trace');
    assert.deepEqual(logger.formatter, Logger.colorFormatter);
  });

  await t.test('Logging to file', async () => {
    const file = dir.child('file.log');
    const stream = (await file.touch()).createWriteStream();
    const logger = new Logger({destination: stream, level: 'error', formatter: Logger.stringFormatter});
    assert.deepEqual(logger.destination, stream);
    logger.error('Works');
    logger.error('Works too');
    logger.fatal('I ♥ Mojolicious');
    logger.error('This too');
    logger.trace('Not this');
    logger.debug('This not');
    while (stream.writableLength) {
      await sleep(10);
    }
    let content = await file.readFile('utf8');
    assert.match(content, /\[\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d+Z\] \[error\] Works\n/);
    assert.match(content, /\[.+\] \[error\] Works too\n/);
    assert.match(content, /\[.+\] \[fatal\] I ♥ Mojolicious\n/);
    assert.match(content, /\[.+\] \[error\] This too\n/);
    assert.doesNotMatch(content, /\[.+\] \[trace\] Not this\n/);
    assert.doesNotMatch(content, /\[.+\] \[debug\] This not\n/);

    logger.level = 'trace';
    logger.trace('Now this');
    logger.debug('And this');
    while (stream.writableLength) {
      await sleep(10);
    }
    content = await file.readFile('utf8');
    assert.match(content, /\[.+\] \[trace\] Now this\n/);
    assert.match(content, /\[.+\] \[debug\] And this\n/);
  });

  await t.test('History', async () => {
    const file = dir.child('file.log');
    const stream = (await file.touch()).createWriteStream();
    const logger = new Logger({destination: stream, level: 'info', historySize: 5, formatter: Logger.stringFormatter});
    assert.deepEqual(logger.destination, stream);
    logger.error('First');
    logger.fatal('Second');
    logger.debug('Third');
    logger.info('Fourth');
    while (stream.writableLength) {
      await sleep(10);
    }
    const content = await file.readFile('utf8');
    assert.match(content, /\[.+\] \[error\] First\n/);
    assert.match(content, /\[.+\] \[fatal\] Second\n/);
    assert.match(content, /\[.+\] \[info\] Fourth\n/);
    assert.doesNotMatch(content, /\[.+\] \[debug\] Third\n/);

    assert.equal(logger.history[0].level, 'error');
    assert.match(logger.history[0].msg, /First/);
    assert.equal(logger.history[1].level, 'fatal');
    assert.match(logger.history[1].msg, /Second/);
    assert.equal(logger.history[2].level, 'info');
    assert.match(logger.history[2].msg, /Fourth/);
    assert.deepEqual(logger.history[3], undefined);

    logger.error('Fifth');
    logger.fatal('Sixth');
    logger.fatal('Seventh');
    while (stream.writableLength) {
      await sleep(10);
    }
    assert.equal(logger.history[0].level, 'fatal');
    assert.match(logger.history[0].msg, /Second/);
    assert.equal(logger.history[1].level, 'info');
    assert.match(logger.history[1].msg, /Fourth/);
    assert.equal(logger.history[2].level, 'error');
    assert.match(logger.history[2].msg, /Fifth/);
    assert.equal(logger.history[3].level, 'fatal');
    assert.match(logger.history[3].msg, /Sixth/);
    assert.equal(logger.history[4].level, 'fatal');
    assert.match(logger.history[4].msg, /Seventh/);
    assert.deepEqual(logger.history[5], undefined);
  });

  await t.test('Logging to stderr', () => {
    const logger = new Logger();
    assert.deepEqual(logger.destination, process.stderr);
  });

  await t.test('Unsupported level', () => {
    const logger = new Logger();
    assert.throws(
      () => {
        logger.level = 'unknown';
      },
      {code: 'ERR_ASSERTION'}
    );
  });

  await t.test('Capturing', () => {
    const logger = new Logger({formatter: Logger.stringFormatter});
    assert.equal(logger.level, 'trace');

    const logs = logger.capture();
    assert.equal(logger.level, 'trace');
    logs.stop();
    assert.equal(logger.level, 'trace');

    const logs2 = logger.capture('info');
    assert.equal(logger.level, 'info');
    logs2.stop();
    assert.equal(logger.level, 'trace');

    const logs3 = logger.capture();
    logger.trace('First');
    logger.debug('Second');
    logger.fatal('Third');
    assert.match(logs3.toString(), /\[trace\].+First\n.+\[debug\].+Second\n.+\[fatal\].+Third\n/);
    logs3.stop();
    logs3.stop();
    assert.match(logs3[0], /First/);
    assert.match(logs3[1], /Second/);
    assert.match(logs3[2], /Third/);
    assert.deepEqual(logs3[3], undefined);

    const logs4 = logger.capture('info');
    logger.trace('First');
    logger.debug('Second');
    logger.fatal('Third');
    assert.doesNotMatch(logs4.toString(), /First/);
    assert.doesNotMatch(logs4.toString(), /Second/);
    assert.match(logs4.toString(), /.+Third\n/);
    assert.match(logs4[0], /Third/);
    assert.deepEqual(logs4[1], undefined);
    logs4.stop();

    const logs5 = logger.capture();
    assert.throws(
      () => {
        logger.capture();
      },
      {message: 'Log messages are already being captured'}
    );
    logs5.stop();
  });

  await t.test('trace', async () => {
    const file = dir.child('trace.log');
    const stream = (await file.touch()).createWriteStream();
    const logger = new Logger({destination: stream, level: 'trace', formatter: Logger.stringFormatter});
    logger.trace('One');
    logger.debug('Two');
    logger.info('Three');
    logger.warn('Four');
    logger.error('Five');
    logger.fatal('Six');
    while (stream.writableLength) {
      await sleep(10);
    }
    const content = await file.readFile('utf8');
    assert.match(content, /\[.+\] \[trace\] One\n/);
    assert.match(content, /\[.+\] \[debug\] Two\n/);
    assert.match(content, /\[.+\] \[info\] Three\n/);
    assert.match(content, /\[.+\] \[warn\] Four\n/);
    assert.match(content, /\[.+\] \[error\] Five\n/);
    assert.match(content, /\[.+\] \[fatal\] Six\n/);
  });

  await t.test('debug', async () => {
    const file = dir.child('debug.log');
    const stream = (await file.touch()).createWriteStream();
    const logger = new Logger({destination: stream, level: 'debug', formatter: Logger.stringFormatter});
    logger.trace('One');
    logger.debug('Two');
    logger.info('Three');
    logger.warn('Four');
    logger.error('Five');
    logger.fatal('Six');
    while (stream.writableLength) {
      await sleep(10);
    }
    const content = await file.readFile('utf8');
    assert.doesNotMatch(content, /\[.+\] \[trace\] One\n/);
    assert.match(content, /\[.+\] \[debug\] Two\n/);
    assert.match(content, /\[.+\] \[info\] Three\n/);
    assert.match(content, /\[.+\] \[warn\] Four\n/);
    assert.match(content, /\[.+\] \[error\] Five\n/);
    assert.match(content, /\[.+\] \[fatal\] Six\n/);
  });

  await t.test('info', async () => {
    const file = dir.child('info.log');
    const stream = (await file.touch()).createWriteStream();
    const logger = new Logger({destination: stream, level: 'info', formatter: Logger.stringFormatter});
    logger.trace('One');
    logger.debug('Two');
    logger.info('Three');
    logger.warn('Four');
    logger.error('Five');
    logger.fatal('Six');
    while (stream.writableLength) {
      await sleep(10);
    }
    const content = await file.readFile('utf8');
    assert.doesNotMatch(content, /\[.+\] \[trace\] One\n/);
    assert.doesNotMatch(content, /\[.+\] \[debug\] Two\n/);
    assert.match(content, /\[.+\] \[info\] Three\n/);
    assert.match(content, /\[.+\] \[warn\] Four\n/);
    assert.match(content, /\[.+\] \[error\] Five\n/);
    assert.match(content, /\[.+\] \[fatal\] Six\n/);
  });

  await t.test('warn', async () => {
    const file = dir.child('warn.log');
    const stream = (await file.touch()).createWriteStream();
    const logger = new Logger({destination: stream, level: 'warn', formatter: Logger.stringFormatter});
    logger.trace('One');
    logger.debug('Two');
    logger.info('Three');
    logger.warn('Four');
    logger.error('Five');
    logger.fatal('Six');
    while (stream.writableLength) {
      await sleep(10);
    }
    const content = await file.readFile('utf8');
    assert.doesNotMatch(content, /\[.+\] \[trace\] One\n/);
    assert.doesNotMatch(content, /\[.+\] \[debug\] Two\n/);
    assert.doesNotMatch(content, /\[.+\] \[info\] Three\n/);
    assert.match(content, /\[.+\] \[warn\] Four\n/);
    assert.match(content, /\[.+\] \[error\] Five\n/);
    assert.match(content, /\[.+\] \[fatal\] Six\n/);
  });

  await t.test('error', async () => {
    const file = dir.child('error.log');
    const stream = (await file.touch()).createWriteStream();
    const logger = new Logger({destination: stream, level: 'error', formatter: Logger.stringFormatter});
    logger.trace('One');
    logger.debug('Two');
    logger.info('Three');
    logger.warn('Four');
    logger.error('Five');
    logger.fatal('Six');
    while (stream.writableLength) {
      await sleep(10);
    }
    const content = await file.readFile('utf8');
    assert.doesNotMatch(content, /\[.+\] \[trace\] One\n/);
    assert.doesNotMatch(content, /\[.+\] \[debug\] Two\n/);
    assert.doesNotMatch(content, /\[.+\] \[info\] Three\n/);
    assert.doesNotMatch(content, /\[.+\] \[warn\] Four\n/);
    assert.match(content, /\[.+\] \[error\] Five\n/);
    assert.match(content, /\[.+\] \[fatal\] Six\n/);
  });

  await t.test('fatal', async () => {
    const file = dir.child('fatal.log');
    const stream = (await file.touch()).createWriteStream();
    const logger = new Logger({destination: stream, level: 'fatal', formatter: Logger.stringFormatter});
    logger.trace('One');
    logger.debug('Two');
    logger.info('Three');
    logger.warn('Four');
    logger.error('Five');
    logger.fatal('Six');
    while (stream.writableLength) {
      await sleep(10);
    }
    const content = await file.readFile('utf8');
    assert.doesNotMatch(content, /\[.+\] \[trace\] One\n/);
    assert.doesNotMatch(content, /\[.+\] \[debug\] Two\n/);
    assert.doesNotMatch(content, /\[.+\] \[info\] Three\n/);
    assert.doesNotMatch(content, /\[.+\] \[warn\] Four\n/);
    assert.doesNotMatch(content, /\[.+\] \[error\] Five\n/);
    assert.match(content, /\[.+\] \[fatal\] Six\n/);
  });

  await t.test('Child logger', async () => {
    const file = dir.child('child.log');
    const stream = (await file.touch()).createWriteStream();
    const logger = new Logger({destination: stream, level: 'trace', formatter: Logger.stringFormatter});
    const child = logger.child({requestId: 123});
    child.trace('One');
    child.debug('Two');
    child.info('Three');
    child.warn('Four');
    child.error('Five');
    logger.info('No prefix');
    child.fatal('Six');
    while (stream.writableLength) {
      await sleep(10);
    }
    const content = await file.readFile('utf8');
    assert.match(content, /\[.+\] \[trace\] \[123\] One\n/);
    assert.match(content, /\[.+\] \[debug\] \[123\] Two\n/);
    assert.match(content, /\[.+\] \[info\] \[123\] Three\n/);
    assert.match(content, /\[.+\] \[warn\] \[123\] Four\n/);
    assert.match(content, /\[.+\] \[error\] \[123\] Five\n/);
    assert.match(content, /\[.+\] \[fatal\] \[123\] Six\n/);
    assert.match(content, /\[.+\] \[info\] No prefix\n/);
  });

  await t.test('Color', async () => {
    const {NO_COLOR} = process.env;
    delete process.env.NO_COLOR;
    process.env.FORCE_COLOR = '1';
    const logger = new Logger({destination: process.stdout, level: 'trace'});
    const output = await captureOutput(async () => {
      logger.trace('One');
      logger.debug('Two');
      logger.info('Three');
      logger.warn('Four');
      logger.error('Five');
      logger.fatal('Six');
    });
    assert.match(output.toString(), /\[.+\] \[trace\] One\n/);
    assert.match(output.toString(), /\[.+\] \[debug\] Two\n/);
    assert.match(output.toString(), /\[.+\] \[info\] Three\n/);
    assert.match(output.toString(), /\[33m\[.+\] \[warn\] Four.*\[39m/);
    assert.match(output.toString(), /\[31m\[.+\] \[error\] Five.*\[39m/);
    assert.match(output.toString(), /\[31m\[.+\] \[fatal\] Six.*\[39m/);
    delete process.env.FORCE_COLOR;
    if (NO_COLOR !== undefined) process.env.NO_COLOR = NO_COLOR;
  });

  await t.test('Color depends on destination', async () => {
    const {NO_COLOR} = process.env;
    delete process.env.NO_COLOR;

    // A terminal with colors, regardless of stdout
    const terminal = new PassThrough();
    terminal.isTTY = true;
    terminal.getColorDepth = () => 8;
    const logger = new Logger({destination: terminal, level: 'trace'});
    logger.warn('One');
    assert.match(terminal.read().toString(), /\[33m\[.+\] \[warn\] One.*\[39m\n$/);

    // A file or pipe
    const pipe = new PassThrough();
    const logger2 = new Logger({destination: pipe, level: 'trace'});
    logger2.error('Two');
    assert.match(pipe.read().toString(), /^\[.+\] \[error\] Two\n$/);

    if (NO_COLOR !== undefined) process.env.NO_COLOR = NO_COLOR;
  });

  await t.test('JSON', async () => {
    const logger = new Logger({destination: process.stdout, level: 'trace', formatter: Logger.jsonFormatter});
    const child = logger.child({requestId: 23, test: 'works'});
    const output = await captureOutput(async () => {
      child.trace('One');
      child.debug('Two');
      child.info('Three');
      child.warn('Four');
      child.error('Five');
      child.fatal('Six');
    });
    assert.match(output.toString(), /"msg":"One"/);
    assert.match(output.toString(), /"time":"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d+Z"/);
    assert.match(output.toString(), /"level":"trace"/);
    assert.match(output.toString(), /"requestId":23/);
    assert.match(output.toString(), /"test":"works"/);
    assert.match(output.toString(), /"msg":"Two"/);
    assert.match(output.toString(), /"msg":"Three"/);
    assert.match(output.toString(), /"msg":"Four"/);
    assert.match(output.toString(), /"msg":"Five"/);
    assert.match(output.toString(), /"msg":"Six"/);

    // One JSON object per line
    const lines = output.toString().split('\n');
    assert.equal(lines.pop(), '');
    assert.deepEqual(
      lines.map(line => JSON.parse(line).msg),
      ['One', 'Two', 'Three', 'Four', 'Five', 'Six']
    );
  });

  await t.test('systemd', async () => {
    const logger = new Logger({destination: process.stdout, level: 'trace', formatter: Logger.systemdFormatter});
    const output = await captureOutput(async () => {
      logger.trace('Seven');
      logger.fatal('Eight');
    });
    assert.match(output.toString(), /<7>\[t\] Seven\n/);
    assert.match(output.toString(), /<2>\[f\] Eight\n/);

    const child = logger.child({requestId: 24, test: 'works'});
    const output2 = await captureOutput(async () => {
      child.trace('One');
      child.debug('Two');
      child.info('Three');
      child.warn('Four');
      child.error('Five');
      child.fatal('Six');
    });
    assert.match(output2.toString(), /<7>\[t\] \[24\] One\n/);
    assert.match(output2.toString(), /<6>\[d\] \[24\] Two\n/);
    assert.match(output2.toString(), /<5>\[i\] \[24\] Three\n/);
    assert.match(output2.toString(), /<4>\[w\] \[24\] Four\n/);
    assert.match(output2.toString(), /<3>\[e\] \[24\] Five\n/);
    assert.match(output2.toString(), /<2>\[f\] \[24\] Six\n/);
  });

  await t.test('Control characters', async () => {
    const data = {level: 'warn', time: 'now', msg: 'a\x1b[31mb\r\n\tc\x7f\x9b♥', requestId: 'd\x00'};
    const escaped = 'a\\x1b[31mb\\x0d\n\tc\\x7f\\x9b♥\n';
    assert.equal(Logger.stringFormatter(data), `[now] [warn] [d\\x00] ${escaped}`);
    assert.equal(Logger.systemdFormatter(data), `<4>[w] [d\\x00] ${escaped}`);
  });
});
