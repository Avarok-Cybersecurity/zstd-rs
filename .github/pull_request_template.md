## What this changes

<!-- One or two sentences. Link the issue if there is one. -->

## Checklist

- [ ] `cargo fmt --all --check` passes
- [ ] `cargo clippy --workspace --all-targets -- -D warnings` passes
- [ ] `cargo test --workspace --release` passes (interop with the C library, golden vectors, regressions)
- [ ] The core still builds for `thumbv7em-none-eabihf` and the wasm module still has no imports
- [ ] Every tracked `.rs` file is still 250 lines or fewer
- [ ] No panic on malformed input, and the output cap is respected
- [ ] No `unsafe` in the core (`#![forbid(unsafe_code)]` stays)
- [ ] New checks have a negative control (shown to fail once, then restored)
- [ ] `CHANGELOG.md` updated under `[Unreleased]` if this changes observable behaviour
- [ ] Title follows conventional commit style, e.g. `fix(decode): reject an oversized RLE block`

## Notes for the reviewer

<!-- Anything non-obvious: an RFC 8878 section, a tradeoff, a benchmark before and after. -->
