// Make sure every workspace package follows the same standard
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const root = read('package.json');
const {version} = read('packages/core/package.json');
const errors = [];

for (const dir of root.workspaces) {
  const pkg = read(`${dir}/package.json`);
  const check = (ok, message) => ok || errors.push(`${pkg.name}: ${message}`);

  check(pkg.version === version, `version ${pkg.version} is not ${version}`);
  check(pkg.type === 'module', 'type must be "module"');
  check(pkg.license === 'MIT', 'license must be MIT');
  check(pkg.author === 'Sebastian Riedel <kraih@mojolicious.org>', 'unexpected author');
  check(pkg.homepage === 'https://mojolicious.github.io/mojo.js/', 'unexpected homepage');
  check(pkg.repository?.url === 'git+https://github.com/mojolicious/mojo.js.git', 'repository must be mojo.js');
  check(pkg.repository?.directory === dir, `repository.directory must be ${dir}`);
  check(pkg.bugs?.url === 'https://github.com/mojolicious/mojo.js/issues', 'unexpected bugs url');
  check(pkg.engines?.node === root.engines.node, `engines.node must be ${root.engines.node}`);
  check(pkg.files?.includes('lib/'), 'files must include lib/');
  check(pkg.exports !== undefined || pkg.bin !== undefined, 'needs exports or bin');
  if (pkg.exports !== undefined) check(JSON.stringify(pkg.exports).includes('"types"'), 'exports need types');

  for (const script of ['build', 'check', 'clean', 'prepublishOnly', 'test']) {
    check(pkg.scripts?.[script] !== undefined, `missing script ${script}`);
  }
  for (const file of ['README.md', 'LICENSE', 'CHANGELOG.md', 'tsconfig.json', 'src', 'test']) {
    check(fs.existsSync(`${dir}/${file}`), `missing ${file}`);
  }

  // Dependencies are hidden behind our own API, so they can be replaced without breaking applications
  const hidden = Object.keys(pkg.dependencies ?? {}).filter(name => name.startsWith('@mojojs/') === false);
  for (const file of fs.globSync(`${dir}/lib/**/*.d.ts`)) {
    const types = fs.readFileSync(file, 'utf8');
    for (const name of hidden) check(types.includes(`'${name}'`) === false, `${file} exposes types from ${name}`);
  }

  for (const deps of [pkg.dependencies, pkg.devDependencies]) {
    for (const [name, range] of Object.entries(deps ?? {})) {
      if (name.startsWith('@mojojs/')) check(range === `^${version}`, `${name} must be ^${version}`);
      // Root devDependencies are the single source of truth, core only repeats those its generators read
      else if (deps === pkg.devDependencies) {
        check(root.devDependencies[name] === range, `devDependency ${name} must match the root (${range})`);
      }
    }
  }
}

assert.deepEqual(errors, [], `\n${errors.join('\n')}`);
console.log(`All ${root.workspaces.length} packages follow the standard`);
