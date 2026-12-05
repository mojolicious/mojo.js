#!/bin/sh
# Install the packed packages into an empty project and use them the way consumers will
set -eu

root=$(pwd)
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
version() { node -p "require('$root/node_modules/$1/package.json').version"; }

npm run clean
npm run build
# All tarballs are installed together, so internal dependencies don't come from the registry
npm pack --workspaces --pack-destination "$dir" > /dev/null

cd "$dir"
npm init -y > /dev/null
npm pkg set type=module
npm install --no-audit --no-fund ./*.tgz "@types/node@$(node -p 'process.versions.node.split(".")[0]')" \
  "typescript@$(version @typescript/native)" "@typescript/typescript6@$(version typescript)" \
  "esbuild@$(version esbuild)" "tap@$(version tap)"

# Every package ships a small JavaScript and TypeScript consumer
for pkg in "$root"/packages/*/test/support/package; do
  name=$(basename "$(dirname "$(dirname "$(dirname "$pkg")")")")
  echo "== $name"
  mkdir "$name"
  cp "$pkg"/*.js "$pkg"/*.ts "$pkg"/tsconfig.json "$name"
  cd "$name"
  for tsc in tsc tsc6; do
    npx $tsc -p tsconfig.json
    npx $tsc -p tsconfig.json --module preserve --moduleResolution bundler
  done
  node app.js
  node app.ts
  cd ..
done

# Browsers get their own types and a bundle without Node.js modules
cd user-agent
npx tsc --ignoreConfig --noEmit --strict --target ES2023 --module preserve --moduleResolution bundler \
  --customConditions browser --lib ESNext,DOM browser.ts
npx esbuild browser.ts --bundle --format=esm --platform=browser --outfile=browser.js
echo 'Browser consumer works'
cd ..

npx mojo version

# Generated applications and plugins pass their own tests (in a plain JavaScript project like users get)
for app in full-app lite-app plugin; do
  echo "== create-$app"
  mkdir "$dir/generated-$app"
  cd "$dir/generated-$app"
  npx --prefix "$dir" "create-$app"
  npm install --no-audit --no-fund "$dir"/*.tgz "tap@$(version tap)"
  if [ -d test ]; then npx tap --disable-coverage --allow-empty-coverage test/*.js; fi
  if [ -f index.js ]; then node index.js get / > /dev/null; fi
done
