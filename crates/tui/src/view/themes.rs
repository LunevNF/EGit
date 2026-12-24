use super::{palette, Palette, Target};
use crate::i18n::Label as L;
use crossterm::event::KeyCode;
use egit_core::shell::THEME_COUNT;
use ratatui::{
    layout::Rect,
    style::{Style, Stylize},
    text::Line,
    widgets::{Block, Clear},
    Frame,
};

/// Selection is a live preview. Only confirmation updates the persisted theme.
pub(crate) struct ThemePicker {
    pub selected: usize,
    first_digit: Option<usize>,
    rows: usize,
}

impl ThemePicker {
    pub fn new(selected: usize) -> Self {
        Self {
            selected,
            first_digit: None,
            rows: 1,
        }
    }

    pub fn navigate(&mut self, code: KeyCode) {
        use KeyCode::*;
        let first = self.first_digit.take();
        self.selected = match code {
            Up | BackTab | Char('k') => self.selected.saturating_sub(1),
            Down | Tab | Char('j') => self.selected + 1,
            Left | PageUp => self.selected.saturating_sub(self.rows),
            Right | PageDown => self.selected + self.rows,
            Home => 0,
            End => THEME_COUNT - 1,
            Char(d @ '0'..='9') => {
                let digit = (d as u8 - b'0') as usize;
                let number = first.unwrap_or_default() * 10 + digit;
                if first.is_none() && digit * 10 <= THEME_COUNT {
                    self.first_digit = Some(digit);
                }
                if !(1..=THEME_COUNT).contains(&number) {
                    return;
                }
                number - 1
            }
            _ => return,
        }
        .min(THEME_COUNT - 1);
    }

    pub(super) fn draw(
        &mut self,
        frame: &mut Frame,
        targets: &mut Vec<(Rect, Target)>,
        t: Palette,
    ) {
        let area = frame.area();
        let columns = ((area.width as usize - 2) / 26).clamp(1, 3);
        self.rows = THEME_COUNT.div_ceil(columns).min(area.height as usize - 3);
        let width = area.width.min((columns * 29 + 2) as u16);
        let height = self.rows as u16 + 3;
        let rect = Rect::new(
            (area.width - width) / 2,
            (area.height - height) / 2,
            width,
            height,
        );
        frame.render_widget(Clear, rect);
        let border = Block::bordered()
            .title(format!(
                "{} {}/{} ",
                L::Themes.get().trim(),
                self.selected + 1,
                THEME_COUNT
            ))
            .style(Style::new().bg(t.bg).fg(t.key));
        let body = border.inner(rect);
        frame.render_widget(border, rect);
        let page = self.rows * columns;
        let start = (self.selected / page) * page;
        let cell = body.width / columns as u16;
        for i in start..(start + page).min(THEME_COUNT) {
            let col = (i - start) / self.rows;
            let row = (i - start) % self.rows;
            let pos = Rect::new(body.x + col as u16 * cell, body.y + row as u16, cell, 1);
            let swatch = palette(i);
            let selected = i == self.selected;
            let (fg, bg) = if selected {
                (t.bg, t.key)
            } else {
                (swatch.fg, swatch.bg)
            };
            let name = format!(" {:02} {}", i + 1, super::fit(swatch.name, 13));
            let marker = if selected { name.bold() } else { name.fg(fg) };
            let line = Line::from(vec![
                marker,
                "  ".bg(swatch.key),
                "  ".bg(swatch.alt),
                "  ".bg(swatch.selection),
            ]);
            frame.render_widget(Block::default().bg(bg).fg(fg), pos);
            frame.render_widget(line, pos);
            targets.push((pos, Target::Theme(i)));
        }
        let bottom = body.bottom() - 1;
        let hint = if body.width >= 55 {
            L::ThemeHint.get()
        } else {
            L::Select.get()
        };
        let cancel_width = Line::from(L::Cancel.get()).width() as u16;
        frame.render_widget(
            hint.fg(t.dim),
            Rect::new(body.x, bottom, body.width - cancel_width, 1),
        );
        let cancel = Rect::new(body.right() - cancel_width, bottom, cancel_width, 1);
        frame.render_widget(L::Cancel.get().fg(t.key), cancel);
        targets.push((cancel, Target::Escape));
    }
}
