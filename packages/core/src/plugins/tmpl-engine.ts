import type {App} from '../app.ts';
import type {MojoContext, MojoRenderOptions} from '../types.ts';
import {Cache} from '../cache.ts';
import Path from '@mojojs/path';
import Template from '@mojojs/template';

type TemplateFunction = (data?: Record<string, any>) => Promise<string>;

/**
 * `@mojojs/template` engine plugin.
 */
export default function tmplEnginePlugin(app: App): void {
  app.renderer.addEngine('tmpl', new TmplEngine());
}

class TmplEngine {
  cache = new Cache<TemplateFunction>();
  // Separate, because an inline template could look like a path
  inlineCache = new Cache<TemplateFunction>();

  async render(ctx: MojoContext, options: MojoRenderOptions): Promise<string> {
    let template;

    if (options.inline !== undefined) {
      template = this.inlineCache.get(options.inline);

      if (template === undefined) {
        template = new Template(options.inline).compile();
        this.inlineCache.set(options.inline, template);
      }
    } else {
      template = this.cache.get(options.viewPath);

      if (template === undefined) {
        if (options.viewPath === undefined) throw new Error('viewPath is not defined for tmplEngine');
        const source = await new Path(options.viewPath).readFile('utf8');
        template = new Template(source.toString(), {name: options.viewPath}).compile();
        this.cache.set(options.viewPath, template);
      }
    }

    return await template({...ctx.stash, stash: ctx.stash, ctx, view: options, tags: ctx.tags});
  }
}
