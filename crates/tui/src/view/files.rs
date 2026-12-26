//! Both projections keep Git file indices. Folder headings and secondary lines
//! never become cursor positions or shift the patch or staging targets.
use super::{fit, tail, App, Frame, Line, Palette, Rect, Span, Stylize, Target, L};
use crate::app::Panel::Files;
use ratatui::widgets::Paragraph;

pub(super) fn toggle(
    frame: &mut Frame,
    targets: &mut Vec<(Rect, Target)>,
    active_tree: bool,
    area: Rect,
    t: Palette,
) {
    let labels = [(false, L::FileList.get()), (true, L::FileTree.get())];
    let width = labels
        .iter()
        .map(|(_, label)| Span::raw(*label).width() as u16 + 2)
        .sum::<u16>();
    let available = area.width.saturating_sub(2);
    if available < width {
        return;
    }
    let mut x = area.right() - 1 - width;
    let y = area.bottom() - 1;
    if available >= width + 5 {
        frame.render_widget(" F10 ".fg(t.dim), Rect::new(x - 5, y, 5, 1));
    }
    for (tree, label) in labels {
        let w = Span::raw(label).width() as u16 + 2;
        let pos = Rect::new(x, y, w, 1);
        let label = format!(" {label} ");
        frame.render_widget(
            if tree == active_tree {
                label.fg(t.bg).bg(t.key).bold()
            } else {
                label.fg(t.fg).bg(t.selection)
            },
            pos,
        );
        targets.push((pos, Target::FileView(tree)));
        x += w;
    }
}

enum Row<'a> {
    Folder(usize, &'a str),
    File(usize, usize, &'a str),
    Path(usize, &'a str),
}

fn name(app: &App, n: usize) -> &str {
    if app.comparison.active() {
        &app.patch.files[n].name
    } else {
        &app.repo.as_ref().unwrap().files[n].name
    }
}

// Bound layout work to the viewport, including on very large comparisons.
fn visible(app: &App, height: usize) -> Vec<Row<'_>> {
    let len = app.count(Files);
    let cursor = app.cursor[Files as usize].min(len.saturating_sub(1));
    let mut rows = Vec::new();
    if !app.file_tree {
        let page = (height / 2).max(1);
        let first = cursor
            .saturating_sub(page / 2)
            .min(len.saturating_sub(page));
        for n in first..(first + page).min(len) {
            let path = name(app, n);
            let (dir, file) = path
                .rsplit_once('/')
                .unwrap_or((L::ProjectRoot.get(), path));
            rows.push(Row::File(n, 0, file));
            if height > 1 {
                rows.push(Row::Path(n, dir));
            }
        }
        return rows;
    }

    let mut previous = Vec::new();
    let mut selected = 0;
    for n in cursor.saturating_sub(height)..(cursor + height).min(len) {
        let path = name(app, n);
        let (dir, file) = path.rsplit_once('/').unwrap_or(("", path));
        let folders: Vec<_> = dir.split('/').filter(|s| !s.is_empty()).collect();
        let common = previous
            .iter()
            .zip(&folders)
            .take_while(|(a, b)| a == b)
            .count();
        for (depth, folder) in folders.iter().enumerate().skip(common) {
            rows.push(Row::Folder(depth, folder));
        }
        if n == cursor {
            selected = rows.len();
        }
        rows.push(Row::File(n, folders.len(), file));
        previous = folders;
    }
    let start = selected
        .saturating_sub(height / 2)
        .min(rows.len().saturating_sub(height));
    rows.drain(..start);
    rows.truncate(height);
    rows
}

pub(super) fn draw(frame: &mut Frame, app: &mut App, area: Rect, t: Palette) {
    let w = area.width as usize;
    let indent = |depth: usize| (depth * 2).min(w.saturating_sub(16));
    let rows = visible(app, area.height as usize);
    // Resolve sibling continuations backwards within the visible page.
    let mut pending = Vec::new();
    let mut guides = Vec::with_capacity(rows.len());
    for row in rows.iter().rev() {
        let depth = match row {
            Row::Folder(d, _) | Row::File(_, d, _) => indent(*d) / 2,
            Row::Path(..) => 0,
        };
        pending.resize(depth + 1, false);
        let mut line = String::new();
        for (i, sibling) in pending.iter().enumerate().skip(1) {
            line.push_str(match (i == depth, sibling) {
                (true, true) => "├╌",
                (true, false) => "└╌",
                (false, true) => "╎ ",
                (false, false) => "  ",
            });
        }
        pending[depth] = true;
        guides.push(line);
    }
    let page = rows
        .iter()
        .filter(|row| matches!(row, Row::File(..)))
        .count()
        .max(1);
    let mut targets = Vec::new();
    for (y, (row, guide)) in rows.into_iter().zip(guides.into_iter().rev()).enumerate() {
        let pos = Rect::new(area.x, area.y + y as u16, area.width, 1);
        let target_index = targets.len();
        let (n, line) = match row {
            Row::Folder(_, folder) => {
                let title = format!("  {guide}▾ {folder}/");
                frame.render_widget(fit(&title, w).fg(t.key), pos);
                continue;
            }
            Row::Path(n, dir) => {
                let offset = if app.comparison.active() { 4 } else { 8 };
                let line = format!(
                    "{}{}",
                    " ".repeat(offset),
                    tail(dir, w.saturating_sub(offset))
                );
                (n, Line::from(line.fg(t.dim)))
            }
            Row::File(n, depth, file) => {
                let left = 2 + indent(depth) / 2 * 2;
                let mut parts = vec![
                    if n == app.cursor[2] {
                        "▎".fg(t.key)
                    } else {
                        " ".into()
                    },
                    format!(" {guide}").fg(t.dim),
                ];
                let code = if app.comparison.active() {
                    app.patch.files[n].code
                } else {
                    let f = &app.repo.as_ref().unwrap().files[n];
                    parts.push(if f.mode == "staged" {
                        "[x] ".fg(t.add)
                    } else {
                        "[ ] ".fg(t.dim)
                    });
                    targets.push((
                        Rect::new(pos.x + left as u16, pos.y, 3, 1),
                        Target::Check(n),
                    ));
                    f.code.chars().next().unwrap_or(' ')
                };
                parts.push(format!("{code} ").fg(match code {
                    'A' | '?' => t.add,
                    'D' | 'U' => t.del,
                    _ => t.warn,
                }));
                let width = w.saturating_sub(parts.iter().map(Span::width).sum::<usize>());
                if app.comparison.active() {
                    let delta = &app.patch.files[n];
                    let added = format!(" +{} ", delta.added);
                    let removed = format!("−{}", delta.removed);
                    let available = width.saturating_sub(added.len() + removed.chars().count());
                    if available >= 5 {
                        parts.push(fit(&tail(file, available), available).into());
                        parts.push(added.fg(t.add));
                        parts.push(removed.fg(t.del));
                    } else {
                        parts.push(tail(file, width).into());
                    }
                } else {
                    parts.push(tail(file, width).into());
                }
                (n, Line::from(parts))
            }
        };
        let mut line = Paragraph::new(line);
        if n == app.cursor[Files as usize] {
            line = line.bg(t.selection);
        }
        frame.render_widget(line, pos);
        targets.insert(target_index, (pos, Target::Row(Files, n)));
    }
    app.targets.extend(targets);
    app.page[Files as usize] = page;
}
