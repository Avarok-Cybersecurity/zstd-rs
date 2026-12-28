# Announcing zstd-rs 0.1.0: Zstandard in pure Rust, with level-1 compression 2.8× to 6.9× faster than ruzstd

zstd-rs 0.1.0 is a pure-Rust Zstandard (RFC 8878) compressor and decompressor whose frames decode with the reference C zstd and the other way round; at level 1 it compresses 2.8× to 6.9× faster than ruzstd 0.8, the existing pure-Rust crate, with a better ratio on every message class, and decodes the same frames 1.6× to 3.0× faster (native, Apple M-series). It is not faster than the C library on large inputs.

By [Thomas Braun](https://thomaspbraun.com), founder of Avarok Cybersecurity and creator of the Citadel Protocol. Published 2026-12-24.

zstd-rs has been on [crates.io](https://crates.io/crates/zstd-rs) since 2026-09-28. Add it with
`zstd-rs = "0.1"` ([docs.rs](https://docs.rs/zstd-rs)). It needs Rust 1.85 or newer; the core crate is
`#![no_std]` + `alloc` and `#![forbid(unsafe_code)]` with no dependencies, it builds for
`wasm32-unknown-unknown` as a module with zero imports, and it is licensed MIT OR Apache-2.0.

## What is zstd-rs?

zstd-rs implements both directions of [Zstandard](https://www.rfc-editor.org/rfc/rfc8878), the
compression format Yann Collet created at Meta and specified in RFC 8878. It has the reference's
compression levels from -7 to 22 (fast and dfast; greedy, lazy and lazy2 on hash chains; an optimal
parser), zstd-format dictionaries from `zstd --train` and raw-content dictionaries, magicless frames,
skippable and concatenated frames, and the XXH64 checksum. Every decode call takes a caller-supplied
output cap, and malformed input returns an error instead of panicking.

| crate | what |
|---|---|
| [`zstd-rs`](https://crates.io/crates/zstd-rs) | the codec (`no_std` + `alloc`) |
| [`zstd-rs-exec`](https://crates.io/crates/zstd-rs-exec) | `ThreadPool`, a native `std::thread` executor for the parallel job API |
| `zstd-rs-wasm` (in the repo, not published) | a raw wasm ABI with no imports, a JS wrapper and a Web Worker pool |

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

zstd-rs has its own API; it is not a copy of the [`zstd`](https://crates.io/crates/zstd) crate's
bindings to the C library. Compatibility here means the bytes on the wire.

## How much faster is zstd-rs than ruzstd?

At level 1, 2.8× to 6.9× faster to compress, with a smaller output on every class. ruzstd 0.8 has one
compression level, `Fastest`, and on chat messages its output is larger than the input (ratio 1.036).
Decoding the same frames (the C library's level-3 output), zstd-rs is 1.6× to 3.0× faster.

Compression, native, µs per frame (ratio = compressed bytes ÷ raw bytes):

| class (frames) | zstd-rs level 1 | ruzstd 0.8 `Fastest` | ruzstd ÷ zstd-rs |
|---|---:|---:|---:|
| chat (49) | 4.0 µs, ratio 0.856 | 13.9 µs, ratio 1.036 | 3.5× |
| control (5) | 3.5 µs, ratio 0.916 | 13.2 µs, ratio 1.094 | 3.8× |
| markdown (5) | 9.7 µs, ratio 0.495 | 27.2 µs, ratio 0.623 | 2.8× |
| WebSocket JSON (9) | 19.4 µs, ratio 0.195 | 68.0 µs, ratio 0.249 | 3.5× |
| Yjs updates (30) | 4.1 µs, ratio 0.811 | 14.1 µs, ratio 0.960 | 3.4× |
| Yjs snapshots (3) | 36.5 µs, ratio 0.129 | 133.9 µs, ratio 0.151 | 3.7× |
| file chunks (18) | 67.2 µs, ratio 0.932 | 465.9 µs, ratio 0.937 | 6.9× |

Decompression of identical frames (the C library's level 3), native, µs per frame:

| class (frames) | zstd-rs | ruzstd 0.8 | C zstd 1.5.7 | ruzstd ÷ zstd-rs |
|---|---:|---:|---:|---:|
| chat (49) | 2.22 | 3.47 | 2.22 | 1.6× |
| markdown (5) | 4.08 | 9.13 | 3.24 | 2.2× |
| WebSocket JSON (9) | 7.52 | 22.85 | 4.91 | 3.0× |
| Yjs updates (30) | 1.88 | 3.66 | 1.87 | 1.9× |
| Yjs snapshots (3) | 14.76 | 37.42 | 9.31 | 2.5× |
| file chunks (18) | 5.12 | 13.93 | 2.80 | 2.7× |

The ratios in the last column are computed from the two time columns. ruzstd 0.8 could not decode
any dictionary frame in this corpus (`UninitializedHuffmanTable`), so dictionaries have no ruzstd
column. Every class, the dictionary and level-19 columns and a V8 table are on
[the benchmarks page](https://zstd-rs.avarok.net/docs/benchmarks/).

## How does it compare with the C library?

The ratio is the same to within ±1% at levels 1 and 3, and with a 32 KB dictionary it is better on
Yjs updates (0.429 against 0.452). Speed is close on small frames and behind on large ones:

| class, level 1 | zstd-rs compress | C zstd compress | C ÷ zstd-rs |
|---|---:|---:|---:|
| chat (49) | 4.0 µs | 4.0 µs | 1.0× |
| control (5) | 3.5 µs | 3.9 µs | 1.1× |
| WebSocket JSON (9) | 19.4 µs | 10.6 µs | 0.55× |
| file chunks (18) | 67.2 µs | 29.0 µs | 0.43× |

A ratio above 1× means zstd-rs is faster; below 1×, the C library is.

With a dictionary at level 3, chat takes 1.0 µs against 0.7 µs to compress and 0.50 against 0.34 µs to
decode. On large frames zstd-rs is 1.5× to 2.3× slower to compress and about 1.6× slower to decode. If
you can link C and need its speed, use the C library.

In the browser, where the C library does not build for `wasm32-unknown-unknown`, the comparison is
with other codecs compiled to WebAssembly. On WebSocket JSON under V8 (Node 22), zstd-rs level 1 is
ratio 0.195, 27.7 µs to compress and 9.38 µs to decode; brotli at quality 4 is 0.194, 123.9 µs and
31.79 µs; deflate level 1 is 0.238, 23.9 µs and 17.88 µs; lz4_flex is 0.328, 6.8 µs and 2.19 µs. The
zstd-rs module, encoder and decoder together, is 164 KB, or 64 KB gzipped.

## Why is it faster than ruzstd?

zstd-rs implements the reference's encoder design rather than a single fast mode: the level tables
with size adjustment, hash-table and hash-chain match finders, and Huffman literals and FSE sequence
tables chosen by estimated cost, including the reference's heuristics for small blocks at fast
levels. Dictionaries are parsed once into match tables bound to a level, shared across frames and
threads, and attached to each frame rather than copied into it, which is what keeps small messages
fast. The design is written up in [the design notes](https://zstd-rs.avarok.net/docs/design/).

## How was it measured?

The corpus is real application traffic: chat, control messages, markdown, WebSocket JSON, Yjs
updates and snapshots, and file chunks, 3 to 49 messages per class. Each frame is compressed and
decompressed in a loop (one untimed call, then at least 3 and at most 2,000 timed calls within a
100 ms budget); a cell is the mean time per frame over the class, and the ratio is the sum of
compressed bytes over the sum of raw bytes. The native run is on an Apple M-series arm64 machine,
against the C library (zstd 1.5.7, through the `zstd` 0.13 crate) and ruzstd 0.8; the browser run is
V8 in Node 22. A dictionary is a 32 KB ZDICT dictionary trained on a disjoint corpus, with no
dictionary ID written.

The tables are in
[`docs/BENCHMARKS.md`](https://github.com/Avarok-Cybersecurity/zstd-rs/blob/HEAD/docs/BENCHMARKS.md),
and a machine-readable copy, one JSON line per cell, is
[`bench/published/0.1.0.jsonl`](https://github.com/Avarok-Cybersecurity/zstd-rs/blob/HEAD/bench/published/0.1.0.jsonl).
The harnesses are in `bench/` (native) and `bench/wasm/` (V8) and can be run on your own data.

## How do we know it interoperates with C zstd?

- **C to zstd-rs.** Frames from the C library decode with zstd-rs: levels -5 to 19, 0 B to 3 MB, text,
  random, runs and mixed data, streaming frames without a content size, ZDICT-trained and raw
  dictionaries, multiple and skippable frames.
- **zstd-rs to C.** zstd-rs frames at 17 levels decode with the C library's bulk and streaming
  decoders, and with zstd-rs, including magicless frames.
- **Golden vectors.** The 11 golden-decompression, golden-decompression-errors and
  golden-compression files from zstd v1.5.7 pass.
- **Fuzzing.** Three cargo-fuzz targets: `decode` (75.7 million runs, no finding), `roundtrip`
  (3.7 million runs, no finding) and `diff_c`, differential decoding against C, whose one finding was
  real, is fixed and is kept as a regression test.
- **Negative controls.** Six injected defects are each caught by their test, and the suite is green
  again after each is restored.

Where zstd-rs is stricter than the reference's one-shot decoder, and every format detail, is in
[the compatibility notes](https://zstd-rs.avarok.net/docs/compat/).

## What do these numbers not prove?

- **It is not faster than C zstd.** On large inputs it is 1.5× to 2.3× slower to compress and about
  1.6× slower to decode. The speed claims are against ruzstd only.
- **One corpus, one machine.** The numbers come from one private traffic corpus of 3 to 49 messages
  per class, on one Apple M-series machine (the exact model is not recorded) and one V8 build. The raw
  per-file measurements are not committed, so the tables cannot be re-derived from the repository.
- **ruzstd at its only level.** ruzstd is measured at `Fastest`; a comparison at matched ratio would
  differ. ruzstd decodes its own `Fastest` frames quickly (0.65 µs for chat, where its output is larger
  than the input); the like-for-like decoder comparison is the table on identical frames.
- **Interoperability is tested, not proved.** The interop tests, golden vectors and fuzzing cover a
  lot of input space, but not all of it.
- **One-shot API.** There is no streaming `Read`/`Write` adapter yet, levels 13 to 22 use hash chains
  where the reference uses binary trees, and there is no dictionary trainer (use `zstd --train`).
  Legacy pre-v0.8 frames are not supported.

## Who builds zstd-rs?

[zstd-rs](https://zstd-rs.avarok.net) is an open-source project of
[Avarok Cybersecurity](https://avarok.net), written by Thomas Braun. Avarok's main product is
[Citadel Workspace](https://work.avarok.net), a post-quantum, peer-to-peer collaborative workspace
built on the Citadel Protocol. zstd-rs owes its format to Zstandard, created by Yann Collet at Meta,
and to RFC 8878; its golden test vectors come unmodified from the
[reference repository](https://github.com/facebook/zstd).

The source, issues and changelog are on
[GitHub](https://github.com/Avarok-Cybersecurity/zstd-rs). Release notes and benchmark updates are
posted on [X at @tbraun96](https://x.com/tbraun96).
