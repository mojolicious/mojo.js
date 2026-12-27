import type {ValidationError} from '../types.ts';

/**
 * Validation result class.
 */
export class ValidatorResult {
  /**
   * Validation errors, empty if the value is valid.
   * @example
   * // Show error messages
   * for (const {instancePath, message} of result.errors) {
   *   console.log(`${instancePath} ${message}`);
   * }
   */
  errors: ValidationError[];
  /**
   * Check if the value is valid.
   * @example
   * if (result.isValid === false) return ctx.render({text: 'Validation failed!', status: 400});
   */
  isValid: boolean;

  constructor(isValid: boolean, errors: ValidationError[]) {
    this.isValid = isValid;
    this.errors = errors;
  }
}
