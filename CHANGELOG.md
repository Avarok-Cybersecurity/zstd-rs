# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Documentation

- Every shown install line pins the exact version, and [docs/DEPENDENCIES.md](docs/DEPENDENCIES.md) counts the
  dependencies on all levels beside those of ruzstd. CI checks the pins.
- Project website at <https://zstd-rs.avarok.net>; the full benchmark tables moved to
  [docs/BENCHMARKS.md](docs/BENCHMARKS.md), with [docs/COMPAT.md](docs/COMPAT.md) and
  [docs/DESIGN.md](docs/DESIGN.md) added.
- `zstd-rs` crate metadata: homepage and documentation links.

## [0.1.0] - 2026-09-28

### Added

- `zstd-rs`: a Zstandard (RFC 8878) compressor and decompressor, `#![no_std]` + `alloc`,
  `#![forbid(unsafe_code)]`, no dependencies, Rust 1.85.
  - Decoder: raw, RLE and compressed blocks; all literal and sequence modes; repeat offsets;
    skippable and concatenated frames; XXH64 checksum; a caller-supplied output cap; errors
    instead of panics.
  - Encoder: levels -7 to 22 with the reference's level tables (fast, dfast, greedy, lazy,
    lazy2 and an optimal parser); checksum, content size, dictionary ID and magicless options.
  - Dictionaries: zstd-format (ZDICT) and raw-content, attached to frames rather than copied.
  - `par`: a parallel job API over a caller-supplied `Executor`, byte-identical for every
    executor.
- `zstd-rs-exec`: `ThreadPool`, a native `std::thread` executor for the job API.
- `zstd-rs-wasm` (not published): a `wasm32-unknown-unknown` ABI with no imports, a JS
  wrapper and a Web Worker pool.
- Interop tests against the C library in both directions, the reference's golden vectors,
  and three fuzz targets.

[Unreleased]: https://github.com/Avarok-Cybersecurity/zstd-rs/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/Avarok-Cybersecurity/zstd-rs/releases/tag/v0.1.0
