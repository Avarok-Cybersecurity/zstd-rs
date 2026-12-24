// Writes bench/published/<version>.jsonl from the tables in docs/BENCHMARKS.md: one record per
// cell, so the site's stat cards and chart are computed from the published tables and nothing else.
// Usage: node scripts/bench-tables.mjs [--check]
// --check exits 1 when the committed file differs from what the tables give.
import { readFileSync, writeFileSync } from 'node:fs';

const VERSION = '0.1.0';
const SOURCE = 'docs/BENCHMARKS.md';
const OUT = `bench/published/${VERSION}.jsonl`;
const TABLES = [
  { prefix: '## V8 ', table: 'v8', platform: 'V8 (Node 22), wasm32-unknown-unknown' },
  { prefix: '## Native ', table: 'native', platform: 'Apple M-series arm64' },
  { prefix: '## Decoder speed ', table: 'decode', platform: 'Apple M-series arm64' },
];

const cells = (line) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

function parse(markdown) {
  const lines = markdown.split('\n');
  const records = [];
  for (const spec of TABLES) {
    const at = lines.findIndex((l) => l.startsWith(spec.prefix));
    if (at < 0) throw new Error(`${SOURCE}: no heading starting "${spec.prefix}"`);
    const head = lines.findIndex((l, i) => i > at && l.startsWith('|'));
    const impls = cells(lines[head]).slice(1);
    for (let i = head + 2; i < lines.length && lines[i].startsWith('|'); i++) {
      const [label, ...values] = cells(lines[i]);
      const m = /^(\S+) \((\d+)\)$/.exec(label);
      if (!m || values.length !== impls.length) throw new Error(`${SOURCE}:${i + 1}: unexpected row`);
      values.forEach((v, j) => {
        const nums = v.split('/').map((s) => Number(s.trim()));
        if (nums.length !== 3 || nums.some(Number.isNaN)) throw new Error(`${SOURCE}:${i + 1}: bad cell "${v}"`);
        const [ratio, compressUs, decompressUs] = nums;
        records.push({ table: spec.table, platform: spec.platform, class: m[1], n: Number(m[2]),
          impl: impls[j], ratio, compressUs, decompressUs, source: SOURCE });
      });
    }
  }
  return records;
}

const text = parse(readFileSync(SOURCE, 'utf8')).map((r) => JSON.stringify(r)).join('\n') + '\n';
if (process.argv.includes('--check')) {
  if (readFileSync(OUT, 'utf8') !== text) {
    console.error(`${OUT} is stale: run node scripts/bench-tables.mjs`);
    process.exit(1);
  }
} else {
  writeFileSync(OUT, text);
}
