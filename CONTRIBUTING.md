# Contributing to zstd-rs

Thanks for helping. Bug reports with a minimal input, interop failures against the C library,
benchmark results from other machines and corpora, and fixes are all welcome.

## Ground rules

- **No `unsafe` in the core.** `zstd-rs` has `#![forbid(unsafe_code)]`; `zstd-rs-wasm` allows it
  only for `#[no_mangle]` exports.
- **`no_std` stays.** The core uses `core` and `alloc` only, performs no I/O and owns no threads;
  parallelism goes through the `Executor` trait.
- **Never panic on input.** Malformed frames return an `Error`, and every decode respects the
  caller's output cap.
- **Files stay at or under 250 lines.** Split along a real seam.
- **Tests first.** A bug fix starts with a failing test (an interop case, a golden vector or a
  fuzz regression in `zstd-rs/tests/regressions`). A new check is shown to fail once (break the
  code, watch the test go red, restore); `scripts/negative_controls.sh` does this for six defects.
- **Interop is the contract.** A change to the encoder must keep its frames decodable by the C
  library's bulk and streaming decoders (`tests/ours_to_c.rs`); a change to the decoder must
  keep decoding the C library's frames (`tests/c_to_ours.rs`).

## Before you open a pull request

```sh
cargo fmt --all --check
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace --release
cargo build -p zstd-rs --release --target thumbv7em-none-eabihf
cargo build -p zstd-rs-wasm --release --target wasm32-unknown-unknown
node scripts/check-wasm-imports.mjs target/wasm32-unknown-unknown/release/zstd_rs_wasm.wasm
node zstd-rs-wasm/js/smoke.mjs target/wasm32-unknown-unknown/release/zstd_rs_wasm.wasm
```

Fuzzing needs nightly and cargo-fuzz: `cargo run --release -p zstd-rs --example fuzz_seeds`, then
`cargo +nightly fuzz run -O <decode|roundtrip|diff_c>` from `zstd-rs/`.

Benchmarks (`bench/`) are optional for most changes. If you claim a speed-up, include the before and
after tables, run on the same idle machine. The published tables live in `docs/BENCHMARKS.md`;
after changing them, run `node scripts/bench-tables.mjs` to regenerate `bench/published/`.

## Releasing

Bump `version` in `zstd-rs/Cargo.toml` and `zstd-rs-exec/Cargo.toml` (and the `zstd-rs`
dependency in `zstd-rs-exec`), add the version to `CHANGELOG.md` and `CITATION.cff`, commit, then
push a matching tag:

```sh
git tag v0.1.0 && git push origin v0.1.0
```

`.github/workflows/release.yml` runs the full CI as its gate, refuses a tag that does not match
every crate's version, publishes `zstd-rs` then `zstd-rs-exec` to crates.io with the organisation's
`CARGO_REGISTRY_TOKEN` (skipping any version already published), and creates the GitHub release.
A manual run from the Actions tab is a dry run unless `dry_run` is set to false.

## Licence

zstd-rs is licensed under either of MIT or Apache-2.0 at your option. Unless you explicitly
state otherwise, any contribution intentionally submitted for inclusion in zstd-rs by you,
as defined in the Apache-2.0 licence, shall be dual licensed as above, without any additional
terms or conditions.
