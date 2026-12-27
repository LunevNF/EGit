use super::{clean, fit, tail, Palette, Target, L};
use crate::summary::{Item, Summary};
use crossterm::event::KeyCode;
use ratatui::{
    layout::{Constraint::Length, Layout, Rect},
    style::Stylize,
    text::{Line, Span},
    widgets::{Block, Clear, Paragraph, Wrap},
    Frame,
};

fn counts(item: &Item, t: Palette) -> Vec<Span<'static>> {
    let Some(s) = &item.status else {
        return if item.error.is_some() {
            vec![L::Error.get().fg(t.del)]
        } else {
            vec![]
        };
    };
    let mut parts =
        vec![format!("{}: {}", L::Files, s.changed).fg(if s.changed > 0 { t.warn } else { t.dim })];
    if item.error.is_some() {
        parts.insert(0, format!("{} ", L::Error).fg(t.del));
    }
    if s.cached_at.is_some() {
        parts.insert(0, format!("{} ", L::CachedStatus).fg(t.warn));
    }
    if s.conflicts > 0 {
        parts.push(format!("  ! {}", s.conflicts).fg(t.del));
    }
    if s.upstream.is_some() && !s.upstream_gone {
        parts.push(format!("  ↓ {}", s.behind).fg(t.key));
        parts.push(format!("  ↑ {}", s.ahead).fg(t.add));
    }
    if let Some(label) = crate::projects::status::tracking(s) {
        parts.push(format!("  {label}").fg(t.warn));
    }
    if !s.other_branches.is_empty() {
        parts.push(format!("  ⎇ {}", s.other_branches.len()).fg(t.key));
    }
    if s.filters_disabled {
        parts.push("  !".fg(t.warn));
    }
    if let Some(outcome) = item.outcome {
        parts.push(match outcome {
            L::Done => "  ✓".fg(t.add),
            _ => format!("  {outcome}").fg(t.dim),
        });
    }
    parts
}

fn actions(
    frame: &mut Frame,
    targets: &mut Vec<(Rect, Target)>,
    mut area: Rect,
    report: &Summary,
    t: Palette,
) {
    let names = [(5, L::Check), (2, L::Fetch), (3, L::Pull), (4, L::Push)];
    let full_width = 11
        + Span::raw(L::All.get()).width()
        + names
            .iter()
            .map(|(_, label)| 4 + Span::raw(label.get().trim()).width())
            .sum::<usize>();
    let compact = usize::from(area.width) < full_width + 6;
    let tiny = usize::from(area.width) < full_width;
    let mut add = |code, label: String| {
        let w = (Span::raw(&label).width() as u16).min(area.width);
        if w == 0 {
            return;
        }
        let pos = Rect::new(area.x, area.y, w, 1);
        frame.render_widget(label.fg(t.bg).bg(t.key).bold(), pos);
        targets.push((pos, Target::SummaryKey(code)));
        area.x = area.x.saturating_add(w + 1);
        area.width = area.width.saturating_sub(w + 1);
    };
    if report.busy() {
        add(KeyCode::Esc, L::Cancel.get().into());
        if report.checking() {
            add(KeyCode::Char('a'), format!(" A {} ", L::All));
            add(KeyCode::Char(' '), "Space".into());
        }
    } else if report.confirming {
        add(KeyCode::Esc, " Esc ".into());
        add(
            KeyCode::Enter,
            format!(" Enter {} ", L::Confirm.get().trim()),
        );
    } else {
        add(KeyCode::Esc, "Esc".into());
        let all = match report.selected() {
            0 => "[ ]",
            n if n == report.items.len() => "[x]",
            _ => "[-]",
        };
        add(
            KeyCode::Char('a'),
            if tiny {
                format!("{all}A")
            } else {
                format!("{all}A{}", L::All)
            },
        );
        if !compact {
            add(KeyCode::Char(' '), "Space".into());
        }
        for (f, label) in names {
            let caption = if tiny {
                format!("F{f}")
            } else {
                format!("F{f} {}", label.get().trim())
            };
            add(KeyCode::F(f), caption);
        }
    }
}

// Unchecked rows only need one line. Keep the cursor visible when results arrive
// and a narrow viewport starts wrapping repository counters onto a second line.
fn row_height(item: &Item, width: u16) -> u16 {
    if width < 76 && (item.error.is_some() || item.status.is_some()) {
        2
    } else {
        1
    }
}

fn message_height(message: &str, width: u16) -> u16 {
    let width = usize::from(width);
    let mut lines = 1;
    let mut used = 0;
    for word in message.split_whitespace() {
        let length = Span::raw(word).width();
        if used > 0 && used + 1 + length > width {
            lines += 1;
            used = 0;
        }
        used += usize::from(used > 0) + length;
        while used > width {
            lines += 1;
            used -= width;
        }
    }
    lines
}

fn visible(report: &Summary, width: u16, available: u16) -> (std::ops::Range<usize>, u16) {
    let mut start = report.cursor;
    let mut end = start + 1;
    let mut used = row_height(report.at(start), width).min(available);
    while used < available {
        let above =
            start > 0 && (end == report.count() || report.cursor - start < end - report.cursor);
        if !above && end == report.count() {
            break;
        }
        let height = row_height(report.at(if above { start - 1 } else { end }), width);
        if height > available - used {
            break;
        }
        used += height;
        if above {
            start -= 1;
        } else {
            end += 1;
        }
    }
    (start..end, used)
}

pub(super) fn draw(
    frame: &mut Frame,
    report: &mut Summary,
    targets: &mut Vec<(Rect, Target)>,
    t: Palette,
) {
    let screen = frame.area();
    let width = screen.width.min(150);
    let inner_width = width - 2;
    let selected = report.at(report.cursor);
    let detail_height = if screen.height >= 12
        && selected
            .error
            .as_ref()
            .is_some_and(|e| e.contains(egit_core::GIT_DETAIL))
    {
        3
    } else if screen.height >= 10 && (selected.status.is_some() || selected.error.is_some()) {
        2
    } else {
        1
    };
    // Reserve room for at least one complete repository, even on an 8-line terminal.
    let hint_height = message_height(&report.message, inner_width)
        .min(screen.height - 4 - detail_height - row_height(selected, inner_width));
    let fixed = 4 + detail_height + hint_height;
    let (rows, body_height) = visible(report, inner_width, screen.height - fixed);
    let height = body_height + fixed;
    let area = Rect::new(
        (screen.width - width) / 2,
        (screen.height - height) / 2,
        width,
        height,
    );
    frame.render_widget(Clear, area);
    let title = if report.confirming {
        report.action.label()
    } else {
        L::GroupTitle.get()
    };
    let block = Block::bordered()
        .title(format!(
            " {title}: {}  {} ",
            report.count(),
            clean(&report.root.to_string_lossy())
        ))
        .fg(t.key)
        .bg(t.bg);
    let inner = block.inner(area);
    frame.render_widget(block, area);
    let [stats, body, detail, hint, keys] = Layout::vertical([
        Length(1),
        Length(body_height),
        Length(detail_height),
        Length(hint_height),
        Length(1),
    ])
    .areas(inner);
    let mut parts = vec![];
    if report.confirming {
        parts.push(
            format!(
                "{}: {}   {}: {}",
                report.action.label(),
                report.count(),
                L::Skipped,
                report.skipped
            )
            .fg(t.warn),
        );
    } else if report.total > 0 {
        let op = report.action.label();
        parts.push(
            format!(
                "{}: {}/{}   {}: {}",
                op,
                report.done,
                report.total,
                L::Error,
                report.errors
            )
            .fg(t.key),
        );
        if report.skipped > 0 {
            parts.push(format!("  {}: {}", L::Skipped, report.skipped).fg(t.warn));
        }
        let statuses = report
            .items
            .iter()
            .filter_map(|row| row.status.as_ref())
            .filter(|s| s.cached_at.is_none());
        let changes: usize = statuses.clone().map(|s| s.changed).sum();
        let tracked = statuses.filter(|s| s.upstream.is_some() && !s.upstream_gone);
        let incoming: usize = tracked.clone().map(|s| s.behind).sum();
        let outgoing: usize = tracked.map(|s| s.ahead).sum();
        parts.push(format!("   {}: {changes}   ↓ {incoming}   ↑ {outgoing}", L::Files).fg(t.fg));
    } else {
        parts.push(L::ChooseGroupItems.get().fg(t.dim));
    }
    if !report.confirming {
        parts.insert(
            0,
            format!(
                "{}: {}/{}  ",
                L::Selected,
                report.selected(),
                report.items.len()
            )
            .fg(t.key),
        );
    }
    frame.render_widget(Line::from(parts), stats);
    report.page = rows.len();
    let mut y = body.y;
    for i in rows {
        let item = report.at(i);
        let selected = i == report.cursor;
        let height = row_height(item, body.width).min(body.height);
        let two_lines = height == 2;
        let row = Rect::new(body.x, y, body.width, height);
        y += height;
        let branch = item.status.as_ref().map_or(&item.branch, |s| &s.branch);
        let remote = item.status.as_ref().map_or("", |s| {
            s.remote.as_deref().unwrap_or(if s.cached_at.is_some() {
                ""
            } else {
                L::Local.get()
            })
        });
        let relative = std::path::Path::new(&item.path)
            .strip_prefix(&report.root)
            .ok()
            .filter(|p| !p.as_os_str().is_empty())
            .and_then(|p| p.to_str())
            .unwrap_or(&item.path);
        let w = row.width.saturating_sub(4) as usize;
        let mut suffix = counts(item, t);
        // Keep project and branch columns aligned across clean, dirty and failed rows.
        let width = if body.width < 76 {
            w
        } else {
            w.saturating_sub(32)
        };
        let line = Line::from(vec![
            if item.selected {
                "[x] ".fg(t.key)
            } else {
                "[ ] ".fg(t.dim)
            },
            fit(relative, (width / 2).saturating_sub(1)).fg(t.fg),
            " ".into(),
            fit(branch, (width / 4).saturating_sub(1)).fg(t.alt),
            " ".into(),
            fit(
                item.status
                    .as_ref()
                    .and_then(|s| s.upstream.as_deref())
                    .unwrap_or(remote),
                width - width / 2 - width / 4,
            )
            .fg(t.key),
        ]);
        let lines = if two_lines {
            vec![line, Line::from(suffix)]
        } else {
            let mut line = line;
            line.spans.push(" ".into());
            line.spans.append(&mut suffix);
            vec![line]
        };
        let widget = Paragraph::new(lines);
        frame.render_widget(
            if selected {
                widget.bg(t.selection).bold()
            } else {
                widget
            },
            row,
        );
        targets.push((row, Target::Menu(i)));
        if !report.confirming && (!report.busy() || report.checking()) {
            targets.push((Rect::new(row.x, row.y, 4, 1), Target::Check(i)));
        }
    }
    let item = report.at(report.cursor);
    let mut details = vec![Line::from(tail(&item.path, detail.width as usize).fg(t.fg))];
    if let Some(error) = &item.error {
        details.extend(super::diagnostic_lines(error, t));
    } else if let Some(s) = &item.status {
        let mut fields = vec![format!(
            "{}  {}",
            clean(&s.branch),
            clean(s.remote.as_deref().unwrap_or_default())
        )
        .fg(t.alt)];
        if let Some(label) = crate::projects::status::tracking(s) {
            fields.push(format!("  {label}").fg(t.warn));
        }
        for branch in &s.other_branches {
            let (counts, color) = match (branch.behind, branch.ahead) {
                (Some(0), n) => (format!("↑ {n}"), t.add),
                (Some(n), 0) => (format!("↓ {n}"), t.key),
                (Some(n), m) => (format!("↓ {n} ↑ {m}"), t.warn),
                (None, _) => (String::new(), t.alt),
            };
            fields.push(
                format!(
                    "  ⎇ {} {counts} ({})",
                    clean(&branch.name),
                    clean(&branch.author)
                )
                .fg(color),
            );
        }
        if let Some(date) = s
            .cached_at
            .and_then(|ts| chrono::DateTime::from_timestamp(ts as i64, 0))
        {
            fields.insert(
                0,
                format!(
                    "{} {}  ",
                    L::CachedStatus,
                    date.with_timezone(&chrono::Local).format("%Y-%m-%d %H:%M")
                )
                .fg(t.warn),
            );
        }
        if let Some(upstream) = &s.upstream {
            fields.push(format!("  {}", clean(upstream)).fg(t.dim));
        }
        if s.conflicts > 0 {
            fields.push(format!("  {}: {}", L::Conflicts, s.conflicts).fg(t.del));
        }
        if s.filters_disabled {
            fields.push(format!("  {}", L::FiltersOff).fg(t.warn));
        }
        details.push(Line::from(fields));
    }
    if detail.height < 2 && item.error.is_some() {
        details.remove(0);
    }
    frame.render_widget(Paragraph::new(details), detail);
    frame.render_widget(
        Paragraph::new(report.message.as_str())
            .fg(if report.confirming || report.errors > 0 {
                t.warn
            } else {
                t.dim
            })
            .wrap(Wrap { trim: false }),
        hint,
    );
    actions(frame, targets, keys, report, t);
}
