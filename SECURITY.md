# Security Policy

## Supported versions

| Version | Supported |
|---|---|
| default branch (`main`) | yes |
| latest 0.x minor | yes |
| anything else | no |

Security fixes ship in a patch release of the latest minor version.

## Reporting a vulnerability

Please report privately, not in a public issue: open a private security advisory at
<https://github.com/Avarok-Cybersecurity/zstd-rs/security/advisories/new>.

Include the zstd-rs version or commit, the Rust version (or the browser and engine for the wasm
build), and the input that shows the problem, attached as a file. Expect an acknowledgement within
a few days. Fixes are developed privately and disclosed with the patched release, crediting the
reporter unless you prefer otherwise.

## Threat model

zstd-rs decodes data that may come from an attacker. The core crate performs no I/O and contains
no `unsafe` code (`#![forbid(unsafe_code)]`); every decode call takes a caller-supplied output
cap.

**In scope**, for any input bytes and any dictionary:

- a panic, an abort or an out-of-bounds access while decoding or loading a dictionary;
- writing more than the output cap, or allocating memory out of proportion to the cap and the
  input;
- a hang, or work out of proportion to the input and the cap;
- accepting a frame whose checksum is present and wrong;
- a frame produced by the encoder that the reference decoder rejects or decodes differently;
- memory unsafety of any kind in `zstd-rs-wasm` or the JS wrapper.

**Out of scope:**

- Compression ratio and speed.
- Information leaked by compressed sizes when secret and attacker-controlled data are compressed
  together; compression is not encryption.
- Input the reference's one-shot path accepts but zstd-rs rejects on purpose (docs/COMPAT.md).
- Legacy (pre-v0.8) zstd formats, which are not supported.
