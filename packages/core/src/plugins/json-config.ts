import type {ConfigOptions, MojoApp} from '../types.ts';
import Path from '@mojojs/path';

/**
 * Load JSON configuration file, defaults to `config.json` in the application home directory. Values from an optional
 * mode specific file, like `config.production.json`, have precedence.
 * @example
 * // Load "config.json"
 * app.plugin(jsonConfigPlugin);
 * app.log.debug(app.config.name);
 *
 * // Load a different file
 * app.plugin(jsonConfigPlugin, {file: 'myapp.json'});
 */
export default function jsonConfigPlugin(app: MojoApp, options: ConfigOptions): void {
  if (options.ext === undefined) options.ext = 'json';
  loadConfig(app, options, JSON.parse);
}

export function loadConfig(app: MojoApp, options: ConfigOptions, parser: (config: string) => any): void {
  const filename = new Path(options.file ?? `config.${options.ext}`);
  const filePath = filename.isAbsolute() ? filename : app.home.child(filename.toString());

  const log = app.log;
  if (filePath.existsSync() === true) {
    Object.assign(app.config, parser(filePath.readFileSync().toString()));
    log.trace(`Config file "${filePath.toString()}" loaded`);
  } else {
    log.trace(`Config file "${filePath.toString()}" does not exist`);
  }

  const fileParts = filePath.toString().split('.');
  fileParts.splice(-1, 0, app.mode);
  const modeFilePath = new Path(fileParts.join('.'));
  if (modeFilePath.existsSync() === true) {
    Object.assign(app.config, parser(modeFilePath.readFileSync().toString()));
    log.trace(`Mode specific config file "${filePath.toString()}" loaded`);
  }
}
