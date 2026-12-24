# Design

How zstd-rs is put together: three crates, a `no_std` codec core with no I/O, and a parallelism boundary that lets the
caller decide how jobs run. The format itself is RFC 8878; this page describes the implementation.

## Crates

| Crate | Role |
|---|---|
| `zstd-rs` | the codec: `#![no_std]` + `alloc`, `#![forbid(unsafe_code)]`, no dependencies |
| `zstd-rs-exec` | `ThreadPool`, an `Executor` on `std::thread::scope` with an explicit thread count |
| `zstd-rs-wasm` | the raw wasm ABI (a handle registry, no imports) and the JS wrapper and worker pool (not published) |

## Module map (`zstd-rs/src`)

| Module | What it does |
|---|---|
| `frame` | frame and block headers, standard and magicless formats, skippable frames |
| `bits` | bit readers and writers |
| `xxh64` | the XXH64 content checksum |
| `huf` | Huffman weights, table building, encoding tables and decoding tables, a 4-stream decoder |
| `fse` | FSE normalisation, table descriptions (`ncount`), encoding and decoding tables |
| `decode` | literals, sequence tables, sequence decoding and execution into the caller's buffer |
| `encode` | compression parameters, match finders, sequence store, entropy choice, block and frame assembly |
| `encode/matchers` | `fast`, `dfast`, hash chains (`hc`), `lazy` (greedy/lazy/lazy2) and the optimal parser (`opt`) |
| `dict` | dictionary parsing: zstd format (entropy tables, repeat offsets) and raw content |
| `par` | the parallel job API over an `Executor` |
| `error` | `Error`, one variant per failure class |

Every source file is 250 lines or fewer.

## Decoder

`Decompressor::decompress(frame, dict, max_out, out)` parses each frame header, then each block. Compressed blocks
decode their literals (raw, RLE, or Huffman with one or four streams) and their sequences (predefined, RLE, FSE or
repeat tables), then execute the sequences against the window into `out`. Nothing is written past `max_out`;
`Error::OutputLimit` is returned instead. The XXH64 checksum is verified when present. Malformed input returns an
`Error`, never a panic, and the decoder rejects some input the reference's one-shot path accepts
([COMPAT.md](COMPAT.md)).

## Encoder

`Compressor::new(CompressionConfig)` takes every setting explicitly: level, window log, checksum, content size,
dictionary ID and frame format. The presets are named constants (`FAST` = 1, `DEFAULT` = 3, `HIGH` = 19, `MESSAGE` =
level 3 without a dictionary ID). The level selects parameters from the reference's level tables, adjusted for the
input size: window, chain, hash and search logs, minimum match, target length and strategy.

- **Match finding:** fast and dfast hash tables; greedy, lazy and lazy2 on hash chains; an optimal parser that prices
  literals and matches (btopt/btultra/btultra2-style price DP). Levels 13-22 use hash chains where the reference uses
  binary trees.
- **Entropy:** Huffman literals and FSE sequence tables, chosen by estimated cost, with the reference's heuristics for
  small blocks at fast levels.

## Dictionaries

`Dictionary::new(bytes, DictionaryFormat::Detect)` parses a zstd-format or raw-content dictionary once.
`EncoderDictionary::new(&dict, level)` builds the match tables for one level (like a CDict), and
`DecoderDictionary::new(dict)` holds the entropy tables and content. Both are shared across frames and threads and are
*attached* to each frame rather than copied into it, which is what keeps small messages fast.

## Parallelism boundary

The core never owns a thread. `par::plan(len, job_size, overlap)` splits one input into jobs;
`par::compress_frame(executor, config, data, dict, jobs, out)` compresses each job independently and assembles one
frame. `par::compress_frames` and `par::decompress_frames` work on independent frames. The `Executor` trait has one
method, `map`, which runs a function over items and returns results in order. `par::Sequential` runs them on the calling
thread, `zstd_rs_exec::ThreadPool` on native threads, and `zstd-rs-wasm/js/workers.mjs` on Web Workers. Each job's
bytes depend only on the configuration, the input, the job and the dictionary, so the output is byte-identical for
every executor; `tests/par.rs` and the worker-pool test check it.

## WebAssembly

`zstd-rs-wasm` exports C-ABI functions over a handle registry: buffers (`zr_buf_new`, `zr_buf_ptr`, `zr_buf_len`,
`zr_buf_free`), compressors and dictionaries, `zr_compress`, `zr_decompress` and the job API (`zr_frame_begin`,
`zr_compress_job`, `zr_frame_end`). The module imports nothing; `scripts/check-wasm-imports.mjs` fails CI if that
changes.

## Testing method

Interop with the C library in both directions, the reference's golden vectors, fuzzing with three targets, and
negative controls: `scripts/negative_controls.sh` injects six defects and checks that each is caught by its test and
that the suite is green again after the restore. See [COMPAT.md](COMPAT.md) for the tests and
[BENCHMARKS.md](BENCHMARKS.md) for the measurements.
