# Published benchmark tables

`0.1.0.jsonl` is the three tables of [docs/BENCHMARKS.md](../../docs/BENCHMARKS.md) as JSON Lines,
one record per table cell (`table`, `platform`, `class`, `n`, `impl`, `ratio`, `compressUs`,
`decompressUs`). It is generated, not measured: `node scripts/bench-tables.mjs` writes it, and CI
fails if it differs from the tables. The project site's stat cards and chart are computed from it.

The raw per-file measurements behind the tables are not committed, because the corpus is private.
