import type {Params} from './body/params.ts';
import type {JSONSchema, ValidatorCheck, ValidatorFilter, ValidatorFunction} from './types.ts';
import {Cache} from './cache.ts';
import {ValidatorResult} from './validator/result.ts';
import {Validation} from './validator/validation.ts';
import {Ajv, type ValidateFunction} from 'ajv';

/**
 * Validator class, for form parameters with checks and filters, and for data structures with JSON schemas. The latter is
 * based on `ajv`, and values are automatically converted to the expected type if possible.
 */
export class Validator {
  /**
   * Registered checks, `equalTo`, `in`, `like`, `num` and `size` are available by default.
   */
  checks: Record<string, ValidatorCheck> = {equalTo, in: isIn, like, num, size};
  /**
   * Registered filters, `commaSeparated`, `notEmpty` and `trim` are available by default.
   */
  filters: Record<string, ValidatorFilter> = {commaSeparated, notEmpty, trim};

  private _ajv = new Ajv({coerceTypes: 'array'});
  private _inline = new Cache<ValidateFunction>();

  /**
   * Add a check for form validation, which returns `true` if the value is valid.
   * @example
   * app.validator.addCheck('divisibleBy', (v, name, value, num) => parseInt(value) % num === 0);
   *
   * const v = await ctx.validation();
   * v.required('amount').num().check('divisibleBy', 5);
   */
  addCheck(name: string, fn: ValidatorCheck): this {
    this.checks[name] = fn;
    return this;
  }

  /**
   * Add a filter for form validation, which returns a new value, an array of values, or `null` to remove the value.
   * @example
   * app.validator.addFilter('lowercase', value => value.toLowerCase());
   *
   * const v = await ctx.validation();
   * v.required('email', 'trim', 'lowercase').like(/@/);
   */
  addFilter(name: string, fn: ValidatorFilter): this {
    this.filters[name] = fn;
    return this;
  }

  /**
   * Add a named JSON schema for later use.
   * @example
   * app.validator.addSchema({type: 'object', properties: {id: {type: 'number'}}}, 'userForm');
   * const validate = app.validator.schema('userForm');
   */
  addSchema(schema: JSONSchema, name?: string): void {
    this._ajv.addSchema(schema, name);
  }

  /**
   * Get JSON schema validation function, for a schema or the name of a schema that has been added before.
   * @example
   * const validate = app.validator.schema({type: 'object', properties: {id: {type: 'number'}}});
   * const {isValid, errors} = validate({id: 'not a number'});
   */
  schema(schema: JSONSchema | string): ValidatorFunction {
    const ajv = this._ajv;

    let validate: ValidateFunction | undefined;
    if (typeof schema === 'string') {
      validate = ajv.getSchema(schema);
    } else if (schema.$id !== undefined) {
      if ((validate = ajv.getSchema(schema.$id as string)) === undefined) validate = ajv.compile(schema);
    } else {
      validate = this._compileInline(schema);
    }

    if (validate === undefined) throw new Error(`Invalid schema: ${schema}`);

    return function (data: JSONSchema): ValidatorResult {
      const isValid = (validate as ValidateFunction)(data);

      const errors = [];
      const results = (validate as ValidateFunction).errors;
      if (results != null) {
        for (const error of results) {
          errors.push({instancePath: error.instancePath, schemaPath: error.schemaPath, message: error.message});
        }
      }

      return new ValidatorResult(isValid, errors);
    };
  }

  /**
   * Create a new form validation, usually called with `ctx.validation()`.
   * @example
   * const v = app.validator.validation(new Params('name=kraih'));
   * const isValid = v.required('name').size(1, 20).isValid();
   */
  validation(params: Params, csrfToken: string | null = null): Validation {
    return new Validation(this, params, csrfToken);
  }

  // Inline schemas are usually created in actions, so there is a new object for every request
  private _compileInline(schema: JSONSchema): ValidateFunction {
    const key = JSON.stringify(schema);
    const cached = this._inline.get(key);
    if (cached !== undefined) return cached;

    try {
      const validate = this._ajv.compile(schema);
      this._inline.set(key, validate);
      return validate;
    } finally {
      // The cache of ajv has no limit
      this._ajv.removeSchema(schema);
    }
  }
}

function commaSeparated(value: string): string[] {
  return value
    .split(',')
    .map(part => part.trim())
    .filter(part => part !== '');
}

function equalTo(v: Validation, name: string, value: string, other: string): boolean {
  return v.input.getAll(other).at(-1) === value;
}

function isIn(v: Validation, name: string, value: string, ...choices: string[]): boolean {
  return choices.includes(value);
}

function isWithin(value: number, min = -Infinity, max = Infinity): boolean {
  return value >= min && value <= max;
}

// Unlike "regex.test()", this has no state for regular expressions with "g" flag
function like(v: Validation, name: string, value: string, regex: RegExp): boolean {
  return value.search(regex) !== -1;
}

function notEmpty(value: string): string | null {
  return value === '' ? null : value;
}

function num(v: Validation, name: string, value: string, min?: number, max?: number): boolean {
  return /^-?[0-9]+$/.test(value) && isWithin(Number(value), min, max);
}

function size(v: Validation, name: string, value: string, min?: number, max?: number): boolean {
  return isWithin(value.length, min, max);
}

function trim(value: string): string {
  return value.trim();
}
