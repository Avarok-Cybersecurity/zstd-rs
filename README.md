<div align="center">

<picture>
<source media="(prefers-color-scheme: dark)" srcset="assets/mark-ondark.svg"> <img src="assets/mark.svg"
alt="zstd-rs" height="72">
</picture>

# zstd-rs

**Zstandard (RFC 8878) in pure Rust: a compressor and a decompressor, `no_std` and wasm32-ready, with dictionaries.**

zstd-rs is a pure-Rust implementation of the Zstandard compression format, both directions. Its frames decode with the
reference C zstd, and the reference's frames decode with zstd-rs, at every level and with dictionaries. MIT OR Apache-2.0.

[![crates.io](https://img.shields.io/crates/v/zstd-rs?style=flat-square&color=b03a0b)](https://crates.io/crates/zstd-rs)
[![docs.rs](https://img.shields.io/docsrs/zstd-rs?style=flat-square)](https://docs.rs/zstd-rs)
[![CI](https://img.shields.io/github/actions/workflow/status/Avarok-Cybersecurity/zstd-rs/ci.yml?branch=main&label=CI&style=flat-square)](https://github.com/Avarok-Cybersecurity/zstd-rs/actions/workflows/ci.yml)
[![license](https://img.shields.io/badge/license-MIT%20OR%20Apache--2.0-blue?style=flat-square)](#license)
[![MSRV](https://img.shields.io/badge/MSRV-1.85-6E59A5?style=flat-square)](#compatibility)
[![golden vectors](https://img.shields.io/badge/zstd%201.5.7%20golden%20vectors-suite%20passing-b03a0b?style=flat-square)](docs/COMPAT.md)
[![speed](https://img.shields.io/badge/level%201-2.8--7%C3%97%20faster%20than%20ruzstd-b03a0b?style=flat-square)](#benchmarks)

[Quick start](#quick-start) · [Benchmarks](#benchmarks) · [Limits](#what-this-does-not-prove) ·
[Compatibility](#compatibility) · [FAQ](#questions-people-ask) · Website: [zstd-rs.avarok.net](https://zstd-rs.avarok.net)

</div>

---

**Status.** Version 0.1.0, [on crates.io](https://crates.io/crates/zstd-rs) since 2026-09-28. Rust 1.85 or newer.

**What it is.** zstd-rs is a pure-Rust implementation of [Zstandard](https://www.rfc-editor.org/rfc/rfc8878) (RFC 8878). It includes both the compressor and the decompressor.

- **Runs in the browser.** The core is `#![no_std]` + `alloc` and `#![forbid(unsafe_code)]`, with no C and no `std`. It builds for `wasm32-unknown-unknown`, and the resulting module has **zero imports**.
- **Interoperates with the C library in both directions.** Our frames decode with the reference `zstd`, and its frames decode with ours. This is tested at every level, from 0 bytes to 3 MB, with and without dictionaries. The official golden vectors also pass.
- **Has real compression levels.** It implements the reference's level table from -7 to 22: the fast and dfast strategies; greedy, lazy and lazy2 on hash chains; an optimal parser (btopt/btultra/btultra2-style price DP). Compression ratio is within about 1% of C at the same level, and sometimes better on small inputs.
- **Magicless frames.** The reference's `ZSTD_f_zstd1_magicless` format is supported, which saves 4 bytes per frame.
- **Supports dictionaries.** It loads zstd-format dictionaries (`zstd --train` / ZDICT output, with entropy tables and repeat offsets) as well as raw-content dictionaries. Dictionary match tables are built once and *attached* to each frame, never copied. This is what makes small messages fast.
- **Safe to decode untrusted data.** Malformed input returns an error and never panics, and every decode call takes a caller-supplied output cap.
- **Parallel without owning threads.** The core only plans and runs independent jobs. You bring the `Executor` (threads, Web Workers, or sequential), and the output is byte-identical whichever one you use.

| crate | what |
|---|---|
| `zstd-rs` | the codec (`no_std` + `alloc`) |
| `zstd-rs-exec` | `ThreadPool`: a native `std::thread` executor for the job API |
| `zstd-rs-wasm` | raw wasm ABI (handle registry, no imports) plus a JS wrapper (`js/zstd-rs.mjs`) |

## Quick start

Add the crate. Coming from the `zstd` crate (bindings to the C library), the dependency line changes and the calls
change to the API below; it is zstd-rs's own, not a copy of the bindings':

```diff
 [dependencies]
- zstd = "0.13"
+ zstd-rs = "=0.1.0"
```

The pin is exact, so no later version reaches you before you choose it. Compress and decompress:

```rust
use zstd_rs::{CompressionConfig, Compressor, Decompressor};

let data = b"hello hello hello hello".repeat(100);

// Every setting is explicit; presets are named constants (FAST = 1, DEFAULT = 3, HIGH = 19).
let mut c = Compressor::new(CompressionConfig::DEFAULT)?;
let mut frame = Vec::new();
c.compress(&data, None, &mut frame)?;

// The decoder never writes more than the cap you give it.
let mut out = Vec::new();
Decompressor::new().decompress(&frame, None, 1 << 20, &mut out)?;
assert_eq!(out, data);
# Ok::<(), zstd_rs::Error>(())
```

To use a dictionary, load it once and share it across frames and threads:

```rust
use zstd_rs::*;
# let dict_bytes = b"...trained with zstd --train...".to_vec();
# let msg = b"payload";
let dict = Dictionary::new(&dict_bytes, DictionaryFormat::Detect)?;
let enc = EncoderDictionary::new(&dict, 3)?;          // bound to a level, like a CDict
let dec = DecoderDictionary::new(dict)?;
let mut c = Compressor::new(CompressionConfig::MESSAGE)?; // level 3, no dict ID in the header
let mut frame = Vec::new();
c.compress(msg, Some(&enc), &mut frame)?;
let mut out = Vec::new();
Decompressor::new().decompress(&frame, Some(&dec), 4096, &mut out)?;
# Ok::<(), zstd_rs::Error>(())
```

To compress large inputs in parallel, split one frame into jobs and supply an executor:

```rust
use zstd_rs::{par, CompressionConfig};
# let data = vec![0u8; 1 << 20];
let jobs = par::plan(data.len(), 256 * 1024, 64 * 1024)?; // job size, overlap
let mut frame = Vec::new();
par::compress_frame(&par::Sequential, &CompressionConfig::DEFAULT, &data, None, &jobs, &mut frame)?;
// With zstd-rs-exec: par::compress_frame(&ThreadPool::new(8)?, ...) gives identical bytes.
# Ok::<(), zstd_rs::Error>(())
```

Other parallel entry points:
- `par::compress_frames` / `par::decompress_frames` work on independent frames.
- In the browser, the same pure functions are exported to JS: `zr_frame_begin`, `zr_compress_job`, `zr_frame_end`. A Web Worker pool can run the jobs.

## Interoperability and testing

- `tests/c_to_ours.rs` decodes frames from the reference C library: levels -5..19, sizes 0 B to 3 MB, text, random, runs and mixed data; streaming frames without a content size; ZDICT-trained and raw dictionaries; multiple frames and skippable frames.
- `tests/ours_to_c.rs` takes our frames at 17 levels and checks them with both the C **bulk and streaming** decoders, and with ours.
- `tests/golden.rs` and `tests/ours_to_c.rs` run the reference repository's `golden-decompression`, `golden-decompression-errors` and `golden-compression` vectors (zstd v1.5.7).
- `tests/par.rs` checks that frames built from jobs are valid, and identical across executors.
- Fuzzing (`zstd-rs/fuzz`, cargo-fuzz) has three targets: `decode` (arbitrary bytes, with and without a dictionary, never panics and respects the cap), `roundtrip` (every level ± dictionary; our decoder and C's must both reproduce the input) and `diff_c` (differential decoding against C).

Where zstd-rs is stricter than the reference, and every format detail: [docs/COMPAT.md](docs/COMPAT.md).

## Benchmarks

Measured per frame on a real application-traffic corpus (chat, control, markdown, WebSocket JSON, Yjs updates and
snapshots, file chunks). Each cell is **ratio / compress µs / decompress µs**; ratio is compressed bytes over raw bytes.
Native, Apple M-series arm64, against the C library (zstd 1.5.7) and ruzstd 0.8 (`Fastest`, its only level):

| class (n) | zstd-rs-1 | zstd-c-1 | ruzstd-fastest | zstd-rs decoding C-3 | ruzstd decoding C-3 | zstd-c-3 |
|---|---|---|---|---|---|---|
| chat (49) | 0.856 / 4.0 / 2.13 | 0.858 / 4.0 / 2.13 | 1.036 / 13.9 / 0.65 | 0.851 / 4.2 / 2.22 | 0.851 / 4.2 / 3.47 | 0.851 / 4.2 / 2.22 |
| ws-json (9) | 0.195 / 19.4 / 7.45 | 0.195 / 10.6 / 4.71 | 0.249 / 68.0 / 22.87 | 0.196 / 15.9 / 7.52 | 0.196 / 15.8 / 22.85 | 0.196 / 15.8 / 4.91 |
| file-chunk (18) | 0.932 / 67.2 / 5.60 | 0.938 / 29.0 / 3.34 | 0.937 / 465.9 / 15.30 | 0.931 / 45.8 / 5.12 | 0.931 / 45.8 / 13.93 | 0.931 / 45.7 / 2.80 |

- **Against ruzstd:** our level 1 compresses better on every class, and 2.8-7x faster (chat is 0.856 vs 1.036: ruzstd *grows* chat). Our decoder is 1.6-3x faster on the same frames, and decodes dictionary frames, which ruzstd 0.8 could not.
- **Against zstd-C at the same level:** ratio is equal to within ±1% at levels 1 and 3. Small frames are close (chat with a dictionary: 1.0 vs 0.7 µs to compress, 0.50 vs 0.34 µs to decode); large frames are 1.5-2.3x slower to compress and about 1.6x slower to decode.
- **The wasm module (encoder + decoder, `zstd-rs-wasm`)** is 164 KB, or 64 KB gzipped, with 0 imports.

Every class, the dictionary and level-19 columns, and the V8 (Node 22, wasm32) table against brotli, deflate and
lz4_flex: [docs/BENCHMARKS.md](docs/BENCHMARKS.md).

### How it compares

| | zstd-rs 0.1.0 | ruzstd 0.8 | zstd (C) 1.5.7 |
|---|---|---|---|
| Language | Rust, `#![forbid(unsafe_code)]` | Rust | C |
| Compression levels | -7 to 22 | `Fastest` only | -7 to 22 |
| Dictionary frames (this corpus) | encodes and decodes | could not decode (`UninitializedHuffmanTable`) | encodes and decodes |
| Builds for `wasm32-unknown-unknown` | yes, 0 imports | yes (in the V8 table) | not for this target |
| [dependencies](docs/DEPENDENCIES.md), all levels | 0 | 1 | not a registry package, not counted |
| Speed (native, this corpus) | reference point | 2.8-7x slower level-1 compression, 1.6-3x slower decoding | faster on large frames, close on small ones |

## What this does not prove

- **It is not faster than C zstd.** On large inputs native speed is about 45-70% of the C library for compression and about 60% for decompression; small frames with a dictionary are closer. The speed claims here are against ruzstd only.
- **One corpus, one machine.** The numbers come from one private traffic corpus (3 to 49 messages per class) on one Apple M-series machine and one V8 build. The raw CSVs are not committed, so the tables cannot be re-derived from this repository; the harnesses in `bench/` can be run on your own data.
- **ruzstd at its only level.** ruzstd is measured at `Fastest`; a comparison at matched ratio would differ.
- **Interop is tested, not proved.** The C interop tests, 11 golden vectors and fuzzing (3.7 M to 75.7 M runs per target, see PROGRESS.md) cover a lot of input space, but not all of it.

## Compatibility

- **Rust:** 1.85 or newer (`rust-version`). The core is `no_std` + `alloc`; CI builds it for `thumbv7em-none-eabihf`.
- **WebAssembly:** `wasm32-unknown-unknown`, module with no imports; CI runs a V8 round trip and a worker-pool test under Node 22.
- **Format:** Zstandard frames (RFC 8878), magicless frames, skippable and concatenated frames, zstd-format and raw dictionaries. Legacy (pre-v0.8) zstd formats are not supported.

Full table: [docs/COMPAT.md](docs/COMPAT.md).

## Limitations

- The API is one-shot: whole input in, whole frame out. There is no streaming `Read`/`Write` adapter yet. The job API covers large inputs.
- Levels 13-22 use hash chains rather than the reference's binary trees. Their ratio is within about 1-3% of C, and they are slower on large inputs.
- There is no built-in dictionary trainer. Train with `zstd --train` (ZDICT); both formats are loaded.

## How it works

The decoder parses frames and blocks, builds Huffman and FSE tables, and executes sequences into the caller's buffer
under the caller's output cap. The encoder picks a strategy from the reference's level tables (fast, dfast,
greedy/lazy/lazy2 on hash chains, or an optimal parser), then chooses Huffman literals and FSE sequence tables by
estimated cost. Dictionaries are parsed once into match tables bound to a level and attached to each frame. The
parallel API splits one frame into independent jobs that any `Executor` runs. Details: [docs/DESIGN.md](docs/DESIGN.md).

## Questions people ask

**What is zstd-rs?** A Zstandard (RFC 8878) compressor and decompressor written in Rust with no C code, and no `std` and no
`unsafe` in the core crate. It reads and writes the same frames as the reference C library.

**Is zstd-rs faster than ruzstd?** On the benchmark corpus, native Apple M-series: level-1 compression is 2.8-7x faster
and decoding 1.6-3x faster, with a better ratio on every class. See [Benchmarks](#benchmarks).

**Is it faster than the C zstd library?** No. Small frames are close; large inputs are 1.5-2.3x slower to compress and
about 1.6x slower to decode. Use the C library where you can link C and need its speed.

**Can frames from zstd-rs be read by the `zstd` command line tool or library?** Yes. The tests decode our frames with
the C library's bulk and streaming decoders at 17 levels, and decode the C library's frames with ours.

**Does it work in the browser?** Yes. `zstd-rs-wasm` builds for `wasm32-unknown-unknown` with zero imports; the module
is 164 KB (64 KB gzipped) and comes with a JS wrapper and a Web Worker pool for the job API.

**Does it support dictionaries?** Yes: zstd-format dictionaries from `zstd --train` and raw-content dictionaries, for
both compression and decompression. It does not train dictionaries itself.

**Is it safe on untrusted input?** Malformed input returns an error and never panics, and every decode takes an output
cap. The `decode` fuzz target checks both. Report a problem privately: [SECURITY.md](SECURITY.md).

**Can I use it in a commercial or closed-source project?** Yes. It is MIT OR Apache-2.0, at your option.

## Contributing and security

See [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md). Report vulnerabilities
privately, as described in [SECURITY.md](SECURITY.md). Changes are listed in [CHANGELOG.md](CHANGELOG.md).

## License

Licensed under either of [Apache License 2.0](LICENSE-APACHE) or [MIT](LICENSE-MIT) at your option.
The test vectors in `zstd-rs/tests/golden` come from the reference repository (BSD-3-Clause / GPL-2.0); see [NOTICE](NOTICE).

Unless you explicitly state otherwise, any contribution intentionally submitted for inclusion in zstd-rs by you, as
defined in the Apache-2.0 license, shall be dual licensed as above, without any additional terms or conditions.

---
<!-- more-software:begin -->Enjoy superior, free, open-source, non-GPL licensed software? Consider following Thomas Braun
([GitHub](https://github.com/tbraun96) ◆ [thomaspbraun.com](https://thomaspbraun.com) ◆ [LinkedIn](https://linkedin.com/in/tpbraun) ◆ [Medium Blog](https://blog.thomaspbraun.com/)).
Here's a list of more software: [leafmark](https://leafmark.avarok.net) (PDF to Markdown) ◆ [scribal](https://scribal.avarok.net) (HTML to Markdown) ◆ [perennial](https://perennial.avarok.net) (persistent collections) ◆ [tinto](https://tinto.avarok.net) (terminal colours) ◆ [heic-rs](https://heic-rs.avarok.net) (HEIC codec) ◆ [heapdex](https://heapdex.avarok.net) (indexed priority queue) ◆ [glance](https://glance.avarok.net/) (accessibility checker) ◆ [swath](https://swath.avarok.net) (image processing) ◆ [contourist](https://contourist.avarok.net) (bitmap to SVG tracing) ◆ [figtrim](https://figtrim.avarok.net) (short float formatting) ◆ [hueline](https://hueline.avarok.net) (ANSI to HTML) ◆ [spanwise](https://spanwise.avarok.net) (intervals for Python) ◆ [vtgrid](https://vtgrid.avarok.net) (terminal screen for Python) ◆ [geocrumb](https://geocrumb.avarok.net) (geohashes for Python) ◆ [flintstack](https://flintstack.avarok.net) (flame graphs) ◆ [leaptick](https://leaptick.avarok.net) (time scales and epochs) ◆ [atlas](https://atlasinference.io) (LLM inference engine) ◆ [dgx-vllm](https://github.com/Avarok-Cybersecurity/dgx-vllm) (vLLM for DGX) ◆ [Citadel Workspace](https://work.avarok.net) (post-quantum workspace) ◆ [Citadel Protocol SDK](https://avarok.net) (post-quantum encryption SDK) ◆ [vortex](https://vortex.avarok.net) (worker pool) ◆ [rsadb](https://rsadb.avarok.net) (Android Debug Bridge client) ◆ [lattice-db](https://avarok-cybersecurity.github.io/lattice-db/) (graph and vector database) ◆ [rillz](https://github.com/Avarok-Cybersecurity/rillz) (small-frame lossless codec) ◆ [geoharness](https://geo.avarok.net) (site build and deploy) ◆ [ccox](https://github.com/Avarok-Cybersecurity/ccox) (code compliance checks) ◆ [atsgate](https://ats.express) (resume scorer)<!-- more-software:end -->
