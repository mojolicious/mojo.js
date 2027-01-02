import assert from 'node:assert/strict';
import test from 'node:test';
import mojo from '../src/core.ts';
import Path from '@mojojs/path';

test('Renderer app', async t => {
  const app = mojo();

  assert.equal(app.log.level, 'trace');
  app.log.level = 'fatal';

  app.renderer.viewPaths.push(Path.currentFile().sibling('support', 'js', 'renderer-app', 'views').toString());

  app.renderer.addEngine('test', {
    render() {
      return Buffer.from('Hello Test!');
    }
  });

  app.renderer.addEngine('custom', {
    render: (ctx, options) => {
      return Buffer.from(`Custom ${options.inline}`);
    }
  });

  app.renderer.addEngine('string', {
    render: async (ctx, options) => `String ${options.inline} ♥`
  });

  app.renderer.addEngine('broken', {
    render: () => {
      throw new Error('Broken engine');
    }
  });

  app.get('/custom', ctx => ctx.render({inline: 'test', engine: 'custom'}));

  app.get('/string', ctx => ctx.render({inline: 'test', engine: 'string'}));

  app.get('/unicode', ctx => ctx.render({json: {text: 'I ♥ Mojolicious'}}));

  app.get('/broken', ctx => ctx.render({engine: 'broken'}));

  app.get('/formats', {ext: ['html', 'json', 'xml']}, ctx => ctx.render({view: 'foo', format: ctx.stash.ext}));

  app.get('/missing', ctx => ctx.render({view: 'does_not_exist'}));

  app
    .get('/inline/layout')
    .to(ctx => ctx.render({inline: inlineTemplate, inlineLayout: inlineLayout}, {what: 'works'}));

  const ua = await app.newTestUserAgent();
  t.after(() => ua.stop());

  await t.test('Custom engine', async () => {
    (await ua.getOk('/custom')).statusIs(200).bodyLike(/Custom test/);
    (await ua.getOk('/string')).statusIs(200).headerIs('Content-Length', '15').bodyIs('String test ♥');
  });

  await t.test('Unicode', async () => {
    (await ua.getOk('/unicode')).statusIs(200).headerIs('Content-Length', '28').jsonIs({text: 'I ♥ Mojolicious'});
  });

  await t.test('Broken engine', async () => {
    (await ua.getOk('/broken')).statusIs(500).bodyLike(/Broken engine/);
  });

  await t.test('Missing view', async () => {
    (await ua.getOk('/missing')).statusIs(500).bodyLike(/Nothing could be rendered/);
  });

  await t.test('Inline layout', async () => {
    (await ua.getOk('/inline/layout')).statusIs(200).bodyLike(/Header: Test.+this works.+Footer/s);
  });

  await t.test('Inline template that looks like a path', async () => {
    const ctx = app.newMockContext();
    const {path} = app.renderer.findView({view: 'foo', format: 'html'});
    const view = await ctx.renderToString({view: 'foo', format: 'html'});
    assert.match(view, /HTML/);
    assert.equal(await ctx.renderToString({inline: path}), path);
    assert.equal(await ctx.renderToString({view: 'foo', format: 'html'}), view);
  });

  await t.test('Rendering order', async () => {
    const ctx = app.newMockContext();
    assert.equal(await ctx.renderToString({engine: 'test'}), 'Hello Test!');
    assert.deepEqual(await ctx.renderToString({view: 'does-not-exist', engine: 'test'}), null);
    assert.deepEqual(await ctx.renderToString({engine: 'does-not-exist'}), null);
    assert.deepEqual(await ctx.renderToString({inline: 'failed', engine: 'does-not-exist'}), null);
  });

  await t.test('Find views', async () => {
    const view = app.renderer.findView({view: 'foo'});
    assert.match(view.path, /foo\.html\.tmpl/);
    assert.partialDeepStrictEqual(view, {format: 'html', engine: 'tmpl'});
    const view2 = app.renderer.findView({view: 'foo', format: 'json'});
    assert.match(view2.path, /foo\.json\.tmpl/);
    assert.partialDeepStrictEqual(view2, {format: 'json', engine: 'tmpl'});
    const view3 = app.renderer.findView({view: 'foo', format: 'xml'});
    assert.match(view3.path, /foo\.xml\.tmpl/);
    assert.partialDeepStrictEqual(view3, {format: 'xml', engine: 'tmpl'});
    const view4 = app.renderer.findView({view: 'foo', format: 'xml', engine: 'tmpl'});
    assert.match(view4.path, /foo\.xml\.tmpl/);
    assert.partialDeepStrictEqual(view4, {format: 'xml', engine: 'tmpl'});

    const view5 = app.renderer.findView({view: 'bar'});
    assert.match(view5.path, /bar\.xml\.yada/);
    assert.partialDeepStrictEqual(view5, {format: 'xml', engine: 'yada'});

    assert.deepEqual(app.renderer.findView({view: 'foo', format: 'xml', engine: 'yada'}), undefined);
    assert.deepEqual(app.renderer.findView({view: 'bar', format: 'json'}), undefined);
    assert.deepEqual(app.renderer.findView({view: 'baz'}), null);
  });

  await t.test('Multiple formats', async () => {
    (await ua.getOk('/formats.html')).statusIs(200).typeIs('text/html; charset=utf-8').bodyLike(/HTML/);
    (await ua.getOk('/formats.json')).statusIs(200).typeIs('application/json; charset=utf-8').bodyLike(/JSON/);
    (await ua.getOk('/formats.xml')).statusIs(200).typeIs('application/xml').bodyLike(/XML/);
  });

  await t.test('Missing view', async () => {
    const ctx = app.newMockContext();
    let result;
    try {
      await ctx.renderToString({engine: 'tmpl'});
    } catch (error) {
      result = error;
    }
    assert.match(result.toString(), /viewPath is not defined for tmplEngine/);
  });
});

const inlineTemplate = `
<% stash.title = 'Test'; %>
this <%= what %>
`;

const inlineLayout = `
Header: <%= title %>
<%= ctx.content.main %>
Footer
`;
