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
    saved: usize,
    order: Vec<usize>,
    split: usize,
    columns: usize,
    visible: usize,
}

impl ThemePicker {
    pub fn new(selected: usize) -> Self {
        let (mut order, light): (Vec<_>, Vec<_>) =
            (0..THEME_COUNT).partition(|&i| match palette(i).bg {
                ratatui::style::Color::Rgb(r, g, b) => {
                    u32::from(r) * 299 + u32::from(g) * 587 + u32::from(b) * 114 < 128000
                }
                color => color != ratatui::style::Color::White,
            });
        let split = order.len();
        order.extend(light);
        Self {
            saved: selected,
            order,
            split,
            selected,
            first_digit: None,
            columns: 1,
            visible: 1,
        }
    }

    pub fn navigate(&mut self, code: KeyCode) {
        use KeyCode::*;
        let first = self.first_digit.take();
        let index = self.order.iter().position(|&i| i == self.selected).unwrap();
        let col = if index < self.split {
            index
        } else {
            index - self.split
        } % self.columns;
        let row = index - col;
        let next = match code {
            Left | BackTab => index.saturating_sub(1),
            Right | Tab => index + 1,
            PageUp => index.saturating_sub(self.visible * self.columns),
            PageDown => index + self.visible * self.columns,
            Up | Char('k') if row == self.split => {
                ((self.split - 1) / self.columns * self.columns + col).min(self.split - 1)
            }
            Up | Char('k') if row == 0 => index,
            Up | Char('k') => index - self.columns,
            Down | Char('j') if row < self.split && row + self.columns >= self.split => {
                self.split + col
            }
            Down | Char('j') if row + self.columns >= THEME_COUNT => index,
            Down | Char('j') if index < self.split => (index + self.columns).min(self.split - 1),
            Down | Char('j') => index + self.columns,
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
        self.selected = self.order[next];
    }

    pub(super) fn draw(
        &mut self,
        frame: &mut Frame,
        targets: &mut Vec<(Rect, Target)>,
        t: Palette,
    ) {
        let area = frame.area();
        let columns = ((area.width as usize - 2) / 26).clamp(1, 4);
        self.columns = columns;
        let dark_rows = self.split.div_ceil(columns);
        let rows = dark_rows + (THEME_COUNT - self.split).div_ceil(columns) + 2;
        self.visible = rows.min(area.height as usize - 3);
        let index = self.order.iter().position(|&i| i == self.selected).unwrap();
        let width = area.width.min((columns * 29 + 2) as u16);
        let height = self.visible as u16 + 3;
        let rect = Rect::new(
            (area.width - width) / 2,
            (area.height - height) / 2,
            width,
            height,
        );
        frame.render_widget(Clear, rect);
        let border = Block::bordered()
            .title(format!(
                "{} {}/{} [{}] ",
                L::Themes.get().trim(),
                index + 1,
                THEME_COUNT,
                palette(self.saved).name
            ))
            .style(Style::new().bg(t.bg).fg(t.key));
        let body = border.inner(rect);
        frame.render_widget(border, rect);
        let location = |i: usize| {
            if i < self.split {
                (1 + i / columns, i % columns)
            } else {
                (
                    dark_rows + 2 + (i - self.split) / columns,
                    (i - self.split) % columns,
                )
            }
        };
        let start = location(index)
            .0
            .saturating_sub(self.visible / 2)
            .min(rows - self.visible);
        let cell = body.width / columns as u16;
        for (row, label, count) in [
            (0, L::DarkThemes, self.split),
            (dark_rows + 1, L::LightThemes, THEME_COUNT - self.split),
        ] {
            if (start..start + self.visible).contains(&row) {
                let pos = Rect::new(body.x, body.y + (row - start) as u16, body.width, 1);
                frame.render_widget(format!(" {} ({count})", label.get()).fg(t.key).bold(), pos);
            }
        }
        for (number, &i) in self.order.iter().enumerate() {
            let (row, col) = location(number);
            if !(start..start + self.visible).contains(&row) {
                continue;
            }
            let pos = Rect::new(
                body.x + col as u16 * cell,
                body.y + (row - start) as u16,
                cell,
                1,
            );
            let swatch = palette(i);
            let selected = i == self.selected;
            let (fg, bg) = if selected {
                (t.bg, t.key)
            } else {
                (swatch.fg, swatch.bg)
            };
            let name = format!(
                "{}{:02} {}",
                if i == self.saved { "*" } else { " " },
                number + 1,
                super::fit(swatch.name, 13)
            );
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
