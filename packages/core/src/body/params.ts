import {URLSearchParams} from 'node:url';

/**
 * GET/POST parameter class, with all features of `URLSearchParams`.
 */
export class Params extends URLSearchParams {
  /**
   * Check if there are no parameters.
   * @example
   * // Require at least one parameter
   * const params = await ctx.params();
   * if (params.isEmpty) return ctx.render({text: 'Parameters are missing', status: 400});
   */
  get isEmpty(): boolean {
    return [...this].length === 0;
  }

  /**
   * Create a new `Params` object with all empty values removed.
   * @example
   * // Ignore form fields that have not been filled out
   * const params = (await ctx.params()).removeEmpty();
   */
  removeEmpty(): Params {
    const params = new Params();
    for (const [name, value] of this.entries()) {
      if (value !== '') params.append(name, value);
    }
    return params;
  }

  /**
   * Convert parameters into a plain object, useful for validation. Only the last value is used for parameters with the
   * same name.
   * @example
   * // Validate parameters
   * const params = await ctx.params();
   * const validate = ctx.schema({type: 'object', properties: {id: {type: 'number'}}});
   * const result = validate(params.toObject());
   */
  toObject<T extends Record<string, any>>(): T {
    return Object.fromEntries(this) as T;
  }
}
