---
name: lang-rust
description: Rust coding, compiler errors, borrow checker, debugging and testing: cargo, clippy, Result/?, lifetimes, cargo test; lập trình Rust, lỗi biên dịch Rust, borrow checker
languages: [rust]
globs: ["**/*.rs", "**/Cargo.toml"]
---
**Write**: small functions returning `Result<T, E>`; `?` to propagate; `thiserror` for library errors, `anyhow` in binaries; borrow (`&T`, `&mut T`) instead of cloning; iterators over index loops; `#[derive(Debug, Clone, PartialEq)]` on data types; no `unwrap()` outside tests and prototypes (use `expect("why")`).
**Commands**: `cargo check` (fast), `cargo clippy -- -D warnings`, `cargo fmt`, `cargo test`, `cargo run`.

**Compiler errors** — read the error code and the `help:` line, then:
- E0382 use after move → borrow (`&x`), clone only if needed, or restructure ownership.
- E0499/E0502 borrow conflict → shorten the borrow (separate scopes), split the struct, collect first then mutate.
- E0106/E0597 lifetimes → return owned data (`String`, `Vec`) instead of references; add `'a` only when a struct must hold a reference.
- E0277 trait not implemented → derive or implement it, or change the generic bound.
- E0308 mismatched types → `.as_str()`, `&*`, `.into()`, `?` with `From` conversions.
Explain: `rustc --explain E0502`.

**Debug**: `RUST_BACKTRACE=1 cargo run`; `dbg!(&x)`; `cargo test -- --nocapture`; rust-gdb/rust-lldb or the CodeLLDB extension; embedded: `probe-rs`, `defmt` logs.
**Tests**: `#[cfg(test)] mod tests { use super::*; #[test] fn ... }` in the same file; integration tests in `tests/`; `assert_eq!`, `#[should_panic]`; mocks via traits (`mockall`).
