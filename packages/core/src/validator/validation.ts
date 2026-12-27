import type {Params} from '../body/params.ts';
import type {Validator} from '../validator.ts';
import crypto from 'node:crypto';

/**
 * Form validation class, checks are applied to the current field, which is selected with `required()` or `optional()`.
 */
export class Validation {
  /**
   * CSRF token to compare the submitted one with, or `null` if there is none.
   */
  csrfToken: string | null;
  /**
   * Parameters to be validated.
   */
  input: Params;
  /**
   * Validated values, fields with more than one value have an array.
   * @example
   * const {name, tags} = v.output;
   */
  output: Record<string, string | string[]> = {};
  /**
   * Name of the field currently being validated.
   */
  topic: string | null = null;
  /**
   * Validator this validation belongs to.
   */
  validator: Validator;

  _errors = new Map<string, any[]>();

  constructor(validator: Validator, input: Params, csrfToken: string | null = null) {
    this.validator = validator;
    this.input = input;
    this.csrfToken = csrfToken;
  }

  /**
   * Apply a check to all values of the current field, does nothing if the field has no values or already failed.
   * @example
   * v.required('word').check('palindrome');
   */
  check(check: string, ...args: any[]): this {
    const fn = this.validator.checks[check];
    if (fn === undefined) throw new Error(`Invalid check: ${check}`);

    const name = this.topic;
    if (name === null || this.isValid(name) === false) return this;

    // Promises would be truthy
    if (this.getAll(name).every(value => fn(this, name, value, ...args) === true) === false) {
      delete this.output[name];
      this._errors.set(name, [check, ...args]);
    }

    return this;
  }

  /**
   * Check the `csrf_token` parameter, or `X-CSRF-Token` header, against the CSRF token stored in the session.
   * @example
   * // Reject forged requests
   * if (v.csrfProtect().hasError('csrf_token')) return ctx.render({text: 'Bad CSRF token!', status: 403});
   */
  csrfProtect(): this {
    const token = unmaskCSRFToken(this.input.get('csrf_token') ?? '');
    const expected = Buffer.from(this.csrfToken ?? '', 'hex');
    if (token === null || token.length !== expected.length || crypto.timingSafeEqual(token, expected) === false) {
      this._errors.set('csrf_token', ['csrfProtect']);
    }
    return this;
  }

  /**
   * Value needs to be equal to the value of another field.
   * @example
   * v.required('password_again').equalTo('password');
   */
  equalTo(name: string): this {
    return this.check('equalTo', name);
  }

  /**
   * Get name and arguments of the failed check for a field, or `null` if there is none.
   * @example
   * const [check, ...args] = v.error('name') ?? [];
   */
  error(name: string): any[] | null {
    return this._errors.get(name) ?? null;
  }

  /**
   * Names of all fields that failed validation.
   * @example
   * ctx.log.debug(`Invalid fields: ${v.failed.join(', ')}`);
   */
  get failed(): string[] {
    return [...this._errors.keys()].sort();
  }

  /**
   * Get the last validated value of a field, defaults to the current field. Returns `null` if there is none.
   * @example
   * const name = v.get('name');
   */
  get(name?: string): string | null {
    return this.getAll(name).at(-1) ?? null;
  }

  /**
   * Get all validated values of a field, defaults to the current field.
   * @example
   * const tags = v.optional('tags', 'commaSeparated').getAll();
   */
  getAll(name = this.topic): string[] {
    if (name === null || Object.hasOwn(this.output, name) === false) return [];
    return [this.output[name]].flat();
  }

  /**
   * Check if there are parameters to validate.
   * @example
   * // Show empty form first
   * if (v.hasData === false) return ctx.render({view: 'form'});
   */
  get hasData(): boolean {
    return this.input.isEmpty === false;
  }

  /**
   * Check if validation failed for a field, or for any field.
   * @example
   * if (v.hasError()) return ctx.render({view: 'form', status: 400});
   */
  hasError(name?: string): boolean {
    return name === undefined ? this._errors.size > 0 : this._errors.has(name);
  }

  /**
   * Value needs to be one of the choices.
   * @example
   * v.required('color').in('red', 'green', 'blue');
   */
  in(...choices: string[]): this {
    return this.check('in', ...choices);
  }

  /**
   * Check if a field has validated values, defaults to the current field.
   * @example
   * if (v.optional('email').like(/@/).isValid()) await subscribe(v.get('email'));
   */
  isValid(name = this.topic): boolean {
    return name !== null && Object.hasOwn(this.output, name) && this._errors.has(name) === false;
  }

  /**
   * Value needs to match the regular expression.
   * @example
   * v.required('name').like(/^[a-z]+$/i);
   */
  like(regex: RegExp): this {
    return this.check('like', regex);
  }

  /**
   * Value needs to be an integer, optionally within a range.
   * @example
   * v.required('age').num(18);
   * v.required('rating').num(1, 5);
   */
  num(min?: number, max?: number): this {
    return this.check('num', min, max);
  }

  /**
   * Select an optional field for validation, filters are applied to the values first. Fields with only empty values are
   * treated as missing.
   * @example
   * v.optional('nickname', 'trim').size(1, 20);
   */
  optional(name: string, ...filters: string[]): this {
    this.topic = name;

    let values = this.input.getAll(name);
    for (const filter of filters) {
      const fn = this.validator.filters[filter];
      if (fn === undefined) throw new Error(`Invalid filter: ${filter}`);
      values = values.flatMap(value => fn(value) ?? []);
    }
    if (values.some(value => value !== '')) this.output[name] = values.length === 1 ? values[0] : values;

    return this;
  }

  /**
   * Names of all fields that passed validation.
   * @example
   * ctx.log.debug(`Valid fields: ${v.passed.join(', ')}`);
   */
  get passed(): string[] {
    return Object.keys(this.output)
      .filter(name => this.isValid(name))
      .sort();
  }

  /**
   * Select a required field for validation, filters are applied to the values first. Fields with only empty values are
   * treated as missing.
   * @example
   * v.required('name', 'trim').size(1, 20);
   */
  required(name: string, ...filters: string[]): this {
    this.optional(name, ...filters);
    if (Object.hasOwn(this.output, name) === false) this._errors.set(name, ['required']);
    return this;
  }

  /**
   * Value length needs to be within the range, uses the same unit as the `maxlength` attribute in HTML.
   * @example
   * v.required('name').size(1, 20);
   */
  size(min?: number, max?: number): this {
    return this.check('size', min, max);
  }
}

// Mask hex encoded token with a fresh random value, to protect against BREACH attacks on compressed responses
export function maskCSRFToken(token: string): string {
  const raw = Buffer.from(token, 'hex');
  const mask = crypto.randomBytes(raw.length);
  return Buffer.concat([mask, xor(raw, mask)]).toString('hex');
}

function unmaskCSRFToken(masked: string): Buffer | null {
  if (/^[0-9a-f]{80}$/.test(masked) === false) return null;
  const raw = Buffer.from(masked, 'hex');
  return xor(raw.subarray(20), raw.subarray(0, 20));
}

function xor(first: Buffer, second: Buffer): Buffer {
  return Buffer.from(first.map((byte, i) => byte ^ second[i]));
}
