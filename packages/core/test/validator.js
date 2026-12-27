import assert from 'node:assert/strict';
import test from 'node:test';
import {Params} from '../src/body/params.ts';
import {maskCSRFToken} from '../src/validator/validation.ts';
import {Validator} from '../src/validator.ts';

test('Validator', async t => {
  const validator = new Validator();
  const validate = (input, csrfToken) => validator.validation(new Params(input), csrfToken);

  await t.test('Required and optional', () => {
    const v = validate('name=sri&empty=&spaces=%20&blank=&blank=');
    assert.equal(v.hasData, true);
    assert.equal(v.isValid(), false);
    assert.equal(v.get(), null);

    assert.equal(v.required('name').isValid(), true);
    assert.equal(v.get(), 'sri');
    assert.equal(v.optional('missing').isValid(), false);
    assert.equal(v.optional('empty').isValid(), false);
    assert.equal(v.optional('blank').isValid(), false);
    assert.equal(v.hasError(), false);

    assert.equal(v.required('missing').isValid(), false);
    assert.equal(v.required('empty').isValid(), false);
    assert.equal(v.required('spaces', 'trim').isValid(), false);
    assert.equal(v.hasError(), true);
    assert.equal(v.hasError('name'), false);
    assert.equal(v.hasError('missing'), true);
    assert.deepEqual(v.error('missing'), ['required']);
    assert.equal(v.error('name'), null);
    assert.deepEqual(v.failed, ['empty', 'missing', 'spaces']);
    assert.deepEqual(v.passed, ['name']);
    assert.deepEqual(v.output, {name: 'sri'});

    assert.equal(validate('').hasData, false);
  });

  await t.test('Checks', async t => {
    await t.test('equalTo', () => {
      const v = validate('a=x&b=x&c=y');
      assert.equal(v.required('a').equalTo('b').isValid(), true);
      assert.equal(v.required('b').equalTo('missing').isValid(), false);
      assert.equal(v.required('c').equalTo('a').isValid(), false);
      assert.deepEqual(v.error('c'), ['equalTo', 'a']);
    });

    await t.test('in', () => {
      const v = validate('a=x&b=y');
      assert.equal(v.required('a').in('w', 'x').isValid(), true);
      assert.equal(v.required('b').in('w', 'x').isValid(), false);
      assert.deepEqual(v.error('b'), ['in', 'w', 'x']);
    });

    await t.test('like', () => {
      const v = validate('a=abc&a=abc&b=123');
      assert.equal(v.required('a').like(/b/g).isValid(), true);
      assert.equal(
        v
          .required('b')
          .like(/^[a-z]+$/)
          .isValid(),
        false
      );
    });

    await t.test('num', () => {
      const isNum = (value, ...args) =>
        validate({value})
          .required('value')
          .num(...args)
          .isValid();
      assert.equal(isNum('23'), true);
      assert.equal(isNum('-23'), true);
      assert.equal(isNum('0', 0), true);
      assert.equal(isNum('23', 23, 23), true);
      assert.equal(isNum('23', undefined, 22), false);
      assert.equal(isNum('23', 24), false);
      assert.equal(isNum('1'.repeat(5000), 1, 5), false);
      for (const value of ['1.5', '1e3', '0x10', ' 1', '1\n', '-', 'a', '١']) assert.equal(isNum(value), false);
    });

    await t.test('size', () => {
      const v = validate('a=abc&b=abc&c=abc');
      assert.equal(v.required('a').size(3, 3).isValid(), true);
      assert.equal(v.required('b').size(4).isValid(), false);
      assert.equal(v.required('c').size(undefined, 2).isValid(), false);
    });

    await t.test('First failure', () => {
      const v = validate('a=abc');
      v.required('a').size(1, 2).num();
      assert.deepEqual(v.error('a'), ['size', 1, 2]);
      assert.deepEqual(v.output, {});
    });

    await t.test('Custom', () => {
      const validator = new Validator();
      validator.addCheck('divisibleBy', (v, name, value, num) => parseInt(value) % num === 0);
      validator.addCheck('async', async () => true);
      const v = validator.validation(new Params('a=10&b=11&c=1'));
      assert.equal(v.required('a').check('divisibleBy', 5).isValid(), true);
      assert.equal(v.required('b').check('divisibleBy', 5).isValid(), false);
      assert.deepEqual(v.error('b'), ['divisibleBy', 5]);
      assert.equal(v.required('c').check('async').isValid(), false);
      assert.throws(() => v.optional('d').check('missing'), {message: 'Invalid check: missing'});
    });
  });

  await t.test('Filters', () => {
    const validator = new Validator();
    validator.addFilter('lowercase', value => value.toLowerCase());
    const v = validator.validation(new Params('a=%20SRI%20&b=a,%20b,,c&c=&c=d&c=e'));
    assert.equal(v.required('a', 'trim', 'lowercase').get(), 'sri');
    assert.deepEqual(v.required('b', 'commaSeparated').getAll(), ['a', 'b', 'c']);
    assert.deepEqual(v.required('c', 'notEmpty').getAll(), ['d', 'e']);
    assert.deepEqual(v.output, {a: 'sri', b: ['a', 'b', 'c'], c: ['d', 'e']});
    assert.throws(() => v.required('a', 'missing'), {message: 'Invalid filter: missing'});
  });

  await t.test('Multiple values', () => {
    const v = validate('tags=a&tags=b&tags=c');
    assert.equal(v.required('tags').in('a', 'b', 'c').isValid(), true);
    assert.equal(v.get('tags'), 'c');
    assert.deepEqual(v.getAll('tags'), ['a', 'b', 'c']);
    assert.equal(v.required('tags').in('a', 'b').isValid(), false);
    assert.deepEqual(v.getAll('tags'), []);
  });

  await t.test('Field names from the prototype chain', () => {
    const v = validate('__proto__=a&__proto__=b');
    assert.equal(v.optional('name').isValid(), false);
    assert.equal(v.isValid('constructor'), false);
    assert.equal(v.required('constructor').isValid(), false);
    assert.deepEqual(v.getAll('toString'), []);
    assert.deepEqual(v.output, {});
  });

  await t.test('CSRF protection', () => {
    const token = 'a1b2c3d4'.repeat(5);
    const isProtected = (input, csrfToken) => validate(input, csrfToken).csrfProtect().hasError('csrf_token') === false;

    const masked = maskCSRFToken(token);
    assert.equal(isProtected({csrf_token: masked}, token), true);
    assert.equal(isProtected({csrf_token: maskCSRFToken(token)}, token), true);

    assert.equal(isProtected({csrf_token: masked}, 'ff'.repeat(20)), false);
    assert.equal(isProtected({csrf_token: masked}, 'ff'), false);
    assert.equal(isProtected({csrf_token: masked}), false);
    assert.equal(isProtected({csrf_token: token}, token), false);
    assert.equal(isProtected({csrf_token: masked.toUpperCase()}, token), false);
    assert.equal(isProtected({csrf_token: ''}, token), false);
    assert.equal(isProtected({}, token), false);
    assert.equal(isProtected({}, ''), false);
    assert.deepEqual(validate({}).csrfProtect().error('csrf_token'), ['csrfProtect']);
  });

  await t.test('Inline JSON schemas', () => {
    const isValid = (schema, data) => validator.schema(schema)(data).isValid;
    for (let i = 0; i < 2; i++) {
      assert.equal(isValid({type: 'integer', minimum: 1}, 2), true);
      assert.equal(isValid({type: 'integer', minimum: 1}, 0), false);
      assert.equal(isValid({type: 'integer', minimum: 3}, 2), false);
      assert.throws(() => validator.schema({type: 'nope'}), /schema is invalid/);
    }

    // Recursive
    const tree = {type: 'object', properties: {child: {$ref: '#'}}};
    assert.equal(isValid(tree, {child: {child: {}}}), true);
    assert.equal(isValid(tree, {child: {child: 'nope'}}), false);
  });
});
