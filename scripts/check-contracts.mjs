import { readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const contractsRoot = path.join(root, 'packages', 'contracts');
const roots = ['apps', 'packages', 'tests'].map((entry) => path.join(root, entry));
const ignoredDirectories = new Set(['node_modules', 'dist', 'coverage', '.next', '.turbo']);
const contractsSuffixes = ['.types.ts', '.constants.ts', '.utils.ts', '.type.ts', '.constant.ts', '.util.ts'];

const violations = [];

function walk(directory) {
  for (const entry of readdirSync(directory)) {
    const absolute = path.join(directory, entry);
    const stats = statSync(absolute);
    if (stats.isDirectory()) {
      if (ignoredDirectories.has(entry)) continue;
      walk(absolute);
      continue;
    }
    if (!stats.isFile()) continue;
    if (absolute.startsWith(contractsRoot + path.sep)) continue;
    if (contractsSuffixes.some((suffix) => entry.endsWith(suffix))) {
      violations.push(path.relative(root, absolute));
    }
  }
}

for (const directory of roots) {
  walk(directory);
}

if (violations.length > 0) {
  console.error('Contracts ownership violations:');
  for (const violation of violations) {
    console.error(`  - ${violation}`);
  }
  console.error(
    '\nEvery *.types.ts, *.constants.ts and *.utils.ts file must live under packages/contracts.',
  );
  console.error(
    'Move the file into its contracts namespace and import it from there; see AGENTS.md.',
  );
  process.exit(1);
}

console.log('Contracts ownership OK (all *.types.ts/*.constants.ts/*.utils.ts live in packages/contracts).');
