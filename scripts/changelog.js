// Print the CHANGELOG.md section for a version, used by the release workflow
import fs from 'node:fs';

const version = process.argv[2];
const escaped = version.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const changelog = fs.readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8');
const match = changelog.match(new RegExp(`^## v${escaped}\\b.*?\\n([\\s\\S]*?)(?=^## |(?![\\s\\S]))`, 'm'));
if (match === null) {
  console.error(`No changelog entry for version ${version}`);
  process.exit(1);
}
console.log(match[1].trim());
