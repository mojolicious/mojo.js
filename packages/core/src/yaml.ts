import * as yaml from 'js-yaml';

/**
 * Parse YAML, invalid documents cause a `SyntaxError` exception, like with `JSON.parse()`.
 */
export function parseYAML(text: string): unknown {
  try {
    return yaml.load(text);
  } catch (error) {
    if (error instanceof yaml.YAMLException) throw new SyntaxError(error.message, {cause: error});
    throw error;
  }
}

/**
 * Serialize value as YAML, unsupported values cause a `TypeError` exception, like with `JSON.stringify()`.
 */
export function stringifyYAML(value: unknown): string {
  try {
    return yaml.dump(value);
  } catch (error) {
    if (error instanceof yaml.YAMLException) throw new TypeError(error.message, {cause: error});
    throw error;
  }
}
