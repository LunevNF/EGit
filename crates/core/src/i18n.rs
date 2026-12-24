//! Catalog entries use the same order as shell::LANGUAGES.
use crate::shell;
use std::fmt::Display;
use std::sync::{
    atomic::{AtomicUsize, Ordering},
    OnceLock,
};

pub mod client;
pub(crate) mod hosting;
pub(crate) mod ops;
pub type Message = [&'static str; shell::LANGUAGES.len()];

fn index(code: &str) -> usize {
    shell::LANGUAGES
        .iter()
        .position(|&id| id == code)
        .unwrap_or_default()
}

static LANGUAGE: OnceLock<AtomicUsize> = OnceLock::new();
pub(crate) fn update(code: &str) {
    LANGUAGE
        .get_or_init(|| AtomicUsize::new(index(code)))
        .store(index(code), Ordering::Relaxed);
}

pub fn text(message: Message) -> &'static str {
    let choice = LANGUAGE.get_or_init(|| AtomicUsize::new(index(&shell::language())));
    message[choice.load(Ordering::Relaxed)]
}

/// Interpolate once so braces in a path or a server response stay literal.
pub fn format_message(message: Message, args: &[&dyn Display]) -> String {
    use std::fmt::Write;
    let mut parts = text(message).split("{}");
    let mut output = String::from(parts.next().unwrap_or_default());
    for (argument, suffix) in args.iter().zip(parts) {
        let _ = write!(output, "{argument}{suffix}");
    }
    output
}

#[test]
fn interpolation_preserves_literal_braces() {
    assert_eq!(format_message(["{} / {}"; 7], &[&"a{}b", &42]), "a{}b / 42");
}
