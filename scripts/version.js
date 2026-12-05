// Set one version for all packages (lockstep), e.g. "npm run bump -- 5.0.1"
import {execSync} from 'node:child_process';
import fs from 'node:fs';

const version = process.argv[2];
if (!/^\d+\.\d+\.\d+(-[\w.]+)?$/.test(version ?? '')) {
  console.error('Usage: npm run bump -- X.Y.Z');
  process.exit(1);
}

const {workspaces} = JSON.parse(fs.readFileSync('package.json', 'utf8'));
for (const dir of workspaces) {
  const file = `${dir}/package.json`;
  const pkg = JSON.parse(fs.readFileSync(file, 'utf8'));
  pkg.version = version;
  for (const deps of [pkg.dependencies, pkg.devDependencies]) {
    for (const name of Object.keys(deps ?? {})) {
      if (name.startsWith('@mojojs/')) deps[name] = `^${version}`;
    }
  }
  fs.writeFileSync(file, JSON.stringify(pkg, null, 2) + '\n');
}

// Refresh package-lock.json
execSync('npm install --no-audit --no-fund', {stdio: 'inherit'});
console.log(`All packages are now at ${version}, add a CHANGELOG.md entry and tag v${version}`);
