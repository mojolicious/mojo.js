import mojo from '../../../../src/core.ts';

export const app = mojo();

if (app.mode === 'development') app.log.level = 'debug';

app.any('/0').to(ctx => ctx.render({text: 'Zero'}));

app.any('/static/hello.txt', async ctx => {
  await ctx.render({text: `Route: ${ctx.req.method}`});
});

app.get('/fresh', async ctx => {
  if (ctx.app.static.isFresh(ctx, {lastModified: new Date(0)})) return await ctx.res.status(304).send();
  await ctx.render({text: 'Not fresh'});
});

app.start();
