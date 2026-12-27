import type {MojoApp, ConfigOptions} from '../types.ts';
import {parseYAML} from '../yaml.ts';
import {loadConfig} from './json-config.ts';

/**
 * Load YAML configuration file, defaults to `config.yml` in the application home directory. Values from an optional
 * mode specific file, like `config.production.yml`, have precedence.
 * @example
 * // Load "config.yml"
 * app.plugin(yamlConfigPlugin);
 * app.log.debug(app.config.name);
 *
 * // Load a different file
 * app.plugin(yamlConfigPlugin, {file: 'myapp.yml'});
 */
export default function yamlConfigPlugin(app: MojoApp, options: ConfigOptions): void {
  if (options.ext === undefined) options.ext = 'yml';
  loadConfig(app, options, parseYAML);
}
