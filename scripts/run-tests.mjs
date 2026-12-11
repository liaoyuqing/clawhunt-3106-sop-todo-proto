#!/usr/bin/env node
/** run-tests.mjs — 跑 node --test tests/ 并把完整输出写到 docs/checks/unit-tests.log（UTF-8 无 BOM）。 */
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');

const child = spawn(process.execPath, ['--test', 'tests/'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
let out = '';
child.stdout.setEncoding('utf8');
child.stderr.setEncoding('utf8');
child.stdout.on('data', (d) => { out += d; process.stdout.write(d); });
child.stderr.on('data', (d) => { out += d; process.stderr.write(d); });
child.on('close', (code) => {
  fs.mkdirSync(path.join(root, 'docs/checks'), { recursive: true });
  fs.writeFileSync(path.join(root, 'docs/checks/unit-tests.log'), out, 'utf8');
  process.exit(code === 0 ? 0 : 1);
});
