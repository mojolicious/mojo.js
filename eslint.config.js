import js from '@eslint/js';
import {flatConfigs as importXConfigs} from 'eslint-plugin-import-x';
import prettier from 'eslint-plugin-prettier/recommended';
import globals from 'globals';
import {config, configs as tseslintConfigs} from 'typescript-eslint';

export default config(
  {
    ignores: [
      'packages/*/lib/**',
      '**/node_modules/**',
      '**/coverage/**',
      'docs/**',
      'packages/core/{benchmarks,bin,examples,vendor}/**'
    ]
  },
  js.configs.recommended,
  tseslintConfigs.recommended,
  importXConfigs.recommended,
  importXConfigs.typescript,
  prettier,
  {
    languageOptions: {
      globals: globals.node
    },
    rules: {
      'prettier/prettier': 'error',
      'no-duplicate-imports': 'error',
      'no-unneeded-ternary': 'error',
      'prefer-object-spread': 'error',
      'import-x/order': [
        'error',
        {
          groups: ['type', 'builtin', ['sibling', 'parent'], 'index', 'object'],
          'newlines-between': 'never',
          alphabetize: {
            order: 'asc',
            caseInsensitive: true
          }
        }
      ],
      '@typescript-eslint/consistent-type-imports': [
        'error',
        {
          prefer: 'type-imports'
        }
      ],
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          ignoreRestSiblings: true,
          args: 'none'
        }
      ],
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-use-before-define': 'off'
    }
  },
  {
    files: ['packages/core/assets/**'],
    languageOptions: {
      globals: globals.browser
    }
  },
  {
    // Only resolvable once the package has been built and installed
    files: ['packages/*/test/support/package/**'],
    rules: {
      'import-x/no-unresolved': 'off'
    }
  }
);
