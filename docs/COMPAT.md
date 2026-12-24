# Compatibility

What zstd-rs 0.1.0 reads and writes, how that is checked against the reference C library (zstd 1.5.7), and where
zstd-rs deliberately differs from it. zstd-rs is its own API, not a binding to the C library: compatibility here means
the bytes on the wire.

## Format support

| Feature (RFC 8878) | Decode | Encode | Notes |
|---|---|---|---|
| Zstandard frames | yes | yes | levels -7 to 22 (`MIN_LEVEL`, `MAX_LEVEL`) |
| Magicless frames (`ZSTD_f_zstd1_magicless`) | yes | yes | `FrameFormat::Magicless`; saves 4 bytes per frame |
| Raw, RLE and compressed blocks | yes | yes | `Block_Maximum_Size` enforced |
| Literals, all four modes | yes | yes | Huffman literals chosen by estimated cost |
| Sequences, all four table modes | yes | yes | FSE tables chosen by estimated cost |
| Repeat offsets | yes | yes | |
| XXH64 content checksum | checked | optional | `CompressionConfig::checksum` |
| Frame content size | yes | optional | streaming frames without a size decode too |
| Dictionary ID in the header | yes | optional | `CompressionConfig::dict_id`; `MESSAGE` omits it |
| zstd-format dictionaries (ZDICT, `zstd --train`) | yes | yes | entropy tables and repeat offsets loaded |
| Raw-content dictionaries | yes | yes | `DictionaryFormat::Detect` tells them apart |
| Skippable frames | yes | — | skipped |
| Concatenated frames | yes | yes | `par::split_frames`, `par::decompress_frames` |
| Legacy formats (before v0.8) | no | no | out of scope |
| Dictionary training | — | — | not provided; use `zstd --train` |

## How it is checked

| Test | What it checks |
|---|---|
| `tests/c_to_ours.rs` | frames from the C library decode with zstd-rs: levels -5..19, 0 B to 3 MB, text, random, runs and mixed data; streaming frames without a content size; ZDICT-trained and raw dictionaries; multiple and skippable frames |
| `tests/ours_to_c.rs` | zstd-rs frames at 17 levels decode with the C library's bulk and streaming decoders, and with zstd-rs; magicless frames |
| `tests/golden.rs` | the reference repository's `golden-decompression` vectors decode to the reference's output; every `golden-decompression-errors` vector is rejected by both decoders |
| `tests/ours_to_c.rs` (`golden_compression_inputs`) | the `golden-compression` inputs round-trip through both decoders |
| `tests/par.rs` | frames built from parallel jobs are valid and identical across executors |
| `tests/regressions.rs` | inputs found by fuzzing stay fixed |
| fuzz `decode`, `roundtrip`, `diff_c` | no panic and the output cap respected on arbitrary bytes; round trips through both decoders; differential decoding against C |

The golden vectors are 11 files from zstd v1.5.7 (`tests/golden-*`), vendored unmodified under
`zstd-rs/tests/golden` with the reference's BSD-3-Clause licence text. Run the whole suite with
`cargo test --workspace --release`.

## Where zstd-rs is stricter than the reference

The reference's one-shot path accepts some malformed input that its own streaming path, or RFC 8878, rejects.
zstd-rs rejects it too:

- raw and RLE blocks larger than `Block_Maximum_Size`;
- Huffman streams that are not consumed exactly, or that lack an end marker. The reference's fast 4-stream loop
  checks only the output count.

Literal sections and block output are limited to the *frame's* `Block_Maximum_Size` (min(window, 128 KiB)), not just
to 128 KiB. This was the one finding of the `diff_c` fuzz target, and it is kept as a regression test.

## Decoding untrusted input

Every decode call takes an output cap (`max_out`); zstd-rs never writes more and returns `Error::OutputLimit`
instead. Malformed input returns an `Error` (`Truncated`, `BadMagic`, `Corrupt`, `Checksum`, …) and never panics.

## Toolchains and targets

| | |
|---|---|
| Rust | 1.85 or newer (`rust-version = "1.85"`) |
| `no_std` | the core is `#![no_std]` + `alloc`; CI builds it for `thumbv7em-none-eabihf` |
| `unsafe` | the core is `#![forbid(unsafe_code)]`; `zstd-rs-wasm` allows it only for `#[no_mangle]` exports |
| WebAssembly | `wasm32-unknown-unknown`; the module has no imports (checked in CI), 164 KB raw, 64 KB gzipped |
| JavaScript | `zstd-rs-wasm/js/zstd-rs.mjs`; CI runs a round trip and a worker-pool test under Node 22 |
| Native tests | CI runs the full suite on Linux (ubuntu-latest) with stable Rust |
