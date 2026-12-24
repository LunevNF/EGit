use crate::app::{
    App,
    Panel::{self, *},
    Prompt, Target, PANELS,
};
use chrono::{Local, NaiveDate};
use egit_core::{shell::CLASSIC_THEMES, themes::EXTRA_THEMES, Commit};
mod themes;
use ratatui::{
    layout::{
        Constraint::{Length, Min, Percentage},
        Layout, Rect,
    },
    style::{Color, Style, Stylize},
    text::{Line, Span},
    widgets::{Block, Clear, Paragraph},
    Frame,
};
use std::path::Path;
pub(crate) use themes::ThemePicker;

#[derive(Clone, Copy)]
struct Palette {
    name: &'static str,
    bg: Color,
    fg: Color,
    dim: Color,
    key: Color,
    add: Color,
    del: Color,
    alt: Color,
    line: Color,
    warn: Color,
    selection: Color,
}
const fn rgb(n: u32) -> Color {
    Color::Rgb((n >> 16) as u8, (n >> 8) as u8, n as u8)
}
const fn mono(name: &'static str, bg: Color, fg: Color, dim: Color, selection: Color) -> Palette {
    Palette {
        name,
        bg,
        fg,
        dim,
        key: fg,
        add: fg,
        del: fg,
        alt: fg,
        line: if matches!(bg, Color::Black) {
            rgb(0x666666)
        } else {
            rgb(0x888888)
        },
        warn: fg,
        selection,
    }
}
const THEMES: [Palette; CLASSIC_THEMES.len()] = [
    Palette {
        name: "Кибер",
        bg: rgb(0x080f1c),
        fg: rgb(0xd7e4f6),
        dim: rgb(0x91a7c3),
        key: rgb(0x55e9f9),
        add: rgb(0x70f5ba),
        del: rgb(0xff879d),
        alt: rgb(0xc39bff),
        selection: rgb(0x122b39),
        line: rgb(0x354865),
        warn: rgb(0xffd284),
    },
    Palette {
        name: "Матрица",
        bg: rgb(0x030d08),
        fg: rgb(0xc3ffcf),
        dim: rgb(0x82bf94),
        key: rgb(0x42ff82),
        add: rgb(0x6affad),
        del: rgb(0xffac80),
        alt: rgb(0xd3fc83),
        selection: rgb(0x0b2c18),
        line: rgb(0x286d41),
        warn: rgb(0xf5f6a0),
    },
    mono(
        "Чёрно-белая",
        Color::Black,
        Color::White,
        rgb(0xbbbbbb),
        rgb(0x212121),
    ),
    mono(
        "Бело-чёрная",
        Color::White,
        Color::Black,
        rgb(0x555555),
        rgb(0xdedede),
    ),
];

fn palette(index: usize) -> Palette {
    if let Some(palette) = THEMES.get(index) {
        return *palette;
    }
    let (_, name, [bg, panel, fg, muted, line, hot, alt, ok, del, warn]) =
        EXTRA_THEMES[index - THEMES.len()];
    Palette {
        name,
        bg: rgb(bg),
        selection: rgb(panel),
        fg: rgb(fg),
        dim: rgb(muted),
        line: rgb(line),
        key: rgb(hot),
        alt: rgb(alt),
        add: rgb(ok),
        del: rgb(del),
        warn: rgb(warn),
    }
}

fn short(s: &str) -> String {
    s.chars().take(8).collect()
}
fn clean(s: &str) -> String {
    s.chars()
        .map(|c| if c.is_control() { '�' } else { c })
        .collect()
}
fn graph(commit: &Commit, theme: Palette, width: usize) -> Vec<Span<'static>> {
    let mut tracks = vec![' '; 2 * width];
    for &[a, b] in &commit.edges {
        if a.max(b) >= width {
            continue;
        }
        let (lo, hi) = (a.min(b) * 2, a.max(b) * 2);
        for ch in &mut tracks[lo..hi] {
            *ch = if *ch == ' ' { '─' } else { '┼' }
        }
        tracks[2 * a] = if a == b {
            '│'
        } else if a < b {
            '╰'
        } else {
            '╯'
        };
        if a != b {
            tracks[2 * b] = if a < b { '╮' } else { '╭' }
        }
    }
    tracks[commit.lane.min(width - 1) * 2] = if commit.lane >= width {
        '…'
    } else if commit.parents.len() > 1 {
        '◉'
    } else {
        '●'
    };
    let colors = [theme.key, theme.alt, theme.add, theme.del];
    tracks
        .into_iter()
        .enumerate()
        .map(|(i, c)| Span::styled(c.to_string(), colors[(i / 2) % 4]))
        .collect()
}

pub fn activity(commits: &[Commit]) -> String {
    let today = Local::now().date_naive();
    let mut counts = [0usize; 21];
    for c in commits {
        if let Ok(date) = NaiveDate::parse_from_str(&c.date, "%Y-%m-%d") {
            let days = (today - date).num_days();
            if (0..21).contains(&days) {
                counts[20 - days as usize] += 1;
            }
        }
    }
    let peak = counts.iter().copied().max().unwrap_or(1).max(1);
    counts
        .iter()
        .map(|n| [' ', '▁', '▂', '▃', '▄', '▅', '▆', '▇', '█'][(n * 8).div_ceil(peak)])
        .collect()
}
fn fit(text: &str, width: usize) -> String {
    if width == 0 {
        return String::new();
    }
    let mut value = clean(text);
    let mut used = Span::raw(&value).width();
    if used > width {
        // A commit subject may be huge. Measure its visible prefix only once.
        used = 1;
        let mut end = 0;
        for glyph in Span::raw(&value).styled_graphemes(Style::default()) {
            let cells = Span::raw(glyph.symbol).width();
            if used + cells > width {
                break;
            }
            used += cells;
            end += glyph.symbol.len();
        }
        value.truncate(end);
        value.push('…');
    }
    value + " ".repeat(width.saturating_sub(used)).as_str()
}
// Preserve the cursor or the end of a path even for double-width characters.
fn tail(text: &str, width: usize) -> String {
    let value = clean(text);
    if Span::raw(&value).width() <= width {
        return value;
    }
    if width == 0 {
        return String::new();
    }
    let mut start = value.len();
    for (index, _) in value.char_indices().rev() {
        if Span::raw(&value[index..]).width() >= width {
            break;
        }
        start = index;
    }
    format!("…{}", &value[start..])
}
fn sync_counts(repo: &crate::app::Repo, t: Palette) -> Vec<Span<'static>> {
    let mut spans = Vec::new();
    if repo.upstream.is_some() && !repo.upstream_gone {
        for (arrow, count, color) in [("↓", repo.behind, t.key), ("↑", repo.ahead, t.add)] {
            if count > 0 {
                spans.push(format!("  {arrow} ").fg(color).bold());
                spans.push(count.to_string().fg(t.fg));
            }
        }
    }
    spans
}

fn row(app: &App, p: Panel, n: usize, t: Palette, width: u16, lanes: usize) -> Line<'static> {
    let selected = n == app.cursor[p as usize];
    let mut parts: Vec<Span> = vec![];
    if p != Patch {
        parts.push(if selected {
            "▎".fg(t.key)
        } else {
            " ".into()
        });
    }
    let w = width as usize;
    match p {
        Projects => {
            let project = &app.projects[app.indices[0][n]];
            let active = app.repo.as_ref().filter(|r| r.path == project.path);
            parts.push(if active.is_some() {
                "▶ ".fg(t.key)
            } else {
                "└ ".fg(t.key)
            });
            let mut suffix = if let Some(r) = active {
                let state = if r.files.is_empty() {
                    "✓".fg(t.add)
                } else {
                    format!("± {}", r.files.len()).fg(t.warn)
                };
                let mut suffix = vec![state];
                let counts = sync_counts(r, t);
                if w >= 10 + suffix[0].width() + counts.iter().map(Span::width).sum::<usize>() {
                    suffix.extend(counts);
                }
                suffix
            } else {
                vec![fit(&project.branch, 12.min(w / 3)).fg(t.dim)]
            };
            let used = suffix.iter().map(Span::width).sum::<usize>();
            parts.push(fit(&project.name, w.saturating_sub(4 + used)).into());
            parts.append(&mut suffix);
        }
        History => {
            let Some(repo) = &app.repo else {
                return Line::default();
            };
            let c = &repo.commits[app.indices[1][n]];
            parts.push(if c.hash == app.comparison.a {
                "[A] ".fg(t.alt)
            } else if c.hash == app.comparison.b {
                "[B] ".fg(t.add)
            } else {
                "[ ] ".fg(t.dim)
            });
            if app.queries[1].is_empty() {
                parts.extend(graph(c, t, lanes));
            } else {
                parts.push("● ".fg(t.key));
            }
            parts.push(format!("{} ", short(&c.hash)).fg(t.key));
            if !c.refs.is_empty() && w > 45 {
                let refs = c
                    .refs
                    .trim_start_matches("HEAD -> ")
                    .split(", ")
                    .next()
                    .unwrap_or("");
                let tag = fit(refs, w / 5).trim_end().to_owned();
                parts.push(
                    format!(" {tag} ")
                        .fg([t.key, t.alt, t.add, t.warn][c.lane % 4])
                        .bg(t.selection),
                );
                parts.push(" ".into());
            }
            let used = parts.iter().map(Span::width).sum::<usize>();
            let suffix = match w {
                75.. => format!(" {} {}", fit(&c.author, 11), c.date),
                60.. => format!(" {}", c.date),
                _ => String::new(),
            };
            parts.push(
                fit(
                    &c.title,
                    w.saturating_sub(used + 1 + Span::raw(&suffix).width()),
                )
                .into(),
            );
            parts.push(clean(&suffix).fg(t.dim));
        }
        Files if app.comparison.active() => {
            let file = &app.patch.files[n];
            parts.push(format!("{} ", file.code).fg(match file.code {
                'A' => t.add,
                'D' => t.del,
                _ => t.warn,
            }));
            let added = format!(" +{} ", file.added);
            let removed = format!("−{}", file.removed);
            let available = w.saturating_sub(4 + added.len() + removed.chars().count());
            parts.push(fit(&tail(&file.name, available), available).into());
            parts.push(added.fg(t.add));
            parts.push(removed.fg(t.del));
        }
        Files => {
            let Some(r) = &app.repo else {
                return Line::default();
            };
            let f = &r.files[n];
            parts.push(if f.mode == "staged" {
                "[x] ".fg(t.add)
            } else {
                "[ ] ".fg(t.dim)
            });
            parts.push(format!("{} ", f.code).fg(match f.code.as_str() {
                "A" | "?" => t.add,
                "D" | "U" => t.del,
                _ => t.warn,
            }));
            parts.push(tail(&f.name, w.saturating_sub(7)).into());
        }
        Patch => {
            let line = &app.patch.lines[n];
            let (a, b) = app.patch.numbers.get(n).copied().unwrap_or_default();
            if a.is_some() || b.is_some() {
                let number =
                    |n: Option<usize>| n.map_or_else(|| "     ".into(), |v| format!("{v:5}"));
                parts.push(format!("{}  {}  ", number(a), number(b)).fg(t.dim));
                parts.push(clean(line).fg(if a.is_none() {
                    t.add
                } else if b.is_none() {
                    t.del
                } else {
                    t.fg
                }));
            } else {
                let suffix = match app.file() {
                    Some(f) if line.starts_with("@@") => {
                        if f.mode == "staged" {
                            "   INDEX"
                        } else {
                            "   WORKTREE"
                        }
                    }
                    _ => "",
                };
                parts.push(format!("  {}{suffix}", clean(line)).fg(t.alt));
            }
        }
    }
    Line::from(parts)
}
fn button(
    frame: &mut Frame,
    targets: &mut Vec<(Rect, Target)>,
    area: &mut Rect,
    t: Palette,
    label: &str,
    key: char,
    primary: bool,
) {
    let w = Span::raw(label).width() as u16;
    if w > area.width {
        return;
    }
    let pos = Rect::new(area.x, area.y, w, 1);
    let style = if primary {
        Style::new().bg(t.key).fg(t.bg).bold()
    } else {
        Style::new().fg(t.fg).bg(t.selection)
    };
    frame.render_widget(Span::styled(label, style), pos);
    targets.push((
        pos,
        if key == '\x1b' {
            Target::Escape
        } else {
            Target::Key(key)
        },
    ));
    area.x += w + 1;
    area.width = area.width.saturating_sub(w + 1);
}
fn panel(frame: &mut Frame, app: &mut App, p: Panel, area: Rect, t: Palette) {
    let idx = p as usize;
    let c = &app.comparison;
    let len = app.count(p);
    let r = app.repo.as_ref();
    let count = r.map_or(0, |r| r.files.iter().filter(|f| f.mode == "staged").count());
    let file = if c.active() {
        app.patch.files.get(app.cursor[2])
    } else {
        app.patch.files.first()
    };
    let caption = if c.paired() {
        format!("{} -> {}", short(&c.a), short(&c.b))
    } else {
        short(&c.single)
    };
    let (label, info) = match p {
        Projects => ("ПРОЕКТЫ", format!("{len} / {}", app.projects.len())),
        History => {
            let suffix = if app.history_file.is_empty() {
                String::new()
            } else {
                format!(" - {}", clean(&app.history_file))
            };
            (
                "ГРАФ",
                format!("{len}/{}{suffix}", r.map_or(0, |r| r.commits.len())),
            )
        }
        Files if c.active() => (
            "СРАВНЕНИЕ",
            if c.paired() {
                format!("A -> B - {len}")
            } else {
                format!("{caption} - {len}")
            },
        ),
        Files => (
            "ИЗМЕНЕНИЯ",
            format!(
                "{len} - {} {count}",
                if app.pro {
                    "в индексе"
                } else {
                    "выбрано"
                }
            ),
        ),
        Patch => (
            "DIFF",
            file.map_or_else(|| caption.clone(), |d| clean(&d.name)),
        ),
    };
    let active = app.focus == p;
    let mut title = vec![
        " ".into(),
        format!(" {} ", idx + 1)
            .fg(if active { t.bg } else { t.key })
            .bg(if active { t.key } else { t.selection })
            .bold(),
        format!(" {label} ").fg(t.fg).bold(),
    ];
    if let Some(repo) = r.filter(|_| p == History) {
        let counts = sync_counts(repo, t);
        let available = (area.width as usize)
            .saturating_sub(15 + counts.iter().map(Span::width).sum::<usize>());
        if repo.upstream_gone {
            title.push("Нет ветки".fg(t.warn));
        } else if let Some(upstream) = &repo.upstream {
            title.push(
                fit(upstream, available.min(28))
                    .trim_end()
                    .to_owned()
                    .fg(t.dim),
            );
            title.extend(counts);
        } else {
            title.push(
                if app.origin {
                    "Без привязки"
                } else {
                    "Локально"
                }
                .fg(t.dim),
            );
        }
        title.push("  ".into());
    }
    title.push(format!("{info} ").fg(t.dim));
    let block = Block::bordered()
        .border_style(if active { t.key } else { t.line })
        .title(Line::from(title));
    let mut inside = block.inner(area);
    frame.render_widget(block, area);
    app.targets.push((area, Target::Focus(p)));
    if matches!(p, Projects | History) && inside.height > 1 {
        let [search, body] = Layout::vertical([Length(1), Min(0)]).areas(inside);
        inside = body;
        let pair_width = if p == History {
            if search.width >= 63 {
                42
            } else if search.width >= 47 {
                30
            } else {
                13
            }
        } else {
            0
        };
        let [strip, mut pair] = Layout::horizontal([Min(5), Length(pair_width)]).areas(search);
        let query = &app.queries[idx];
        let hint = if p == Projects {
            "Проект, путь, ветка"
        } else {
            "Коммит, ветка, автор, путь"
        };
        frame.render_widget(
            Paragraph::new(Line::from(vec![
                if p == Projects {
                    " / ".fg(t.key)
                } else {
                    " H - ".fg(t.dim)
                },
                if (p == Projects && app.prompt == Some(Prompt::Project))
                    || (p == History && app.prompt == Some(Prompt::HistorySearch))
                {
                    let prefix = if p == Projects { 3 } else { 5 };
                    let available = strip.width.saturating_sub(prefix + 1);
                    format!("{}█", tail(query, available as usize)).fg(t.key)
                } else if query.is_empty() {
                    hint.fg(t.dim)
                } else {
                    clean(query).fg(t.fg)
                },
            ]))
            .bg(t.selection),
            strip,
        );
        app.targets
            .push((strip, Target::Key(if p == Projects { '/' } else { 'h' })));
        if p == History && pair.width < 30 {
            for (key, label) in [('a', " A "), ('x', "⇄"), ('b', " B "), ('\x1b', " × ")] {
                button(frame, &mut app.targets, &mut pair, t, label, key, false);
            }
        } else if p == History {
            let wide = pair.width >= 42;
            let from = if c.a.is_empty() {
                "начало".to_string()
            } else {
                short(&c.a)
            };
            let to = if c.b.is_empty() {
                "конец".to_string()
            } else {
                short(&c.b)
            };
            button(
                frame,
                &mut app.targets,
                &mut pair,
                t,
                &format!(
                    " A {} ",
                    if wide {
                        from
                    } else {
                        from.chars().take(4).collect()
                    }
                ),
                'a',
                false,
            );
            button(frame, &mut app.targets, &mut pair, t, " ⇄ ", 'x', false);
            button(
                frame,
                &mut app.targets,
                &mut pair,
                t,
                &format!(
                    " B {} ",
                    if wide {
                        to
                    } else {
                        to.chars().take(4).collect()
                    }
                ),
                'b',
                false,
            );
            button(
                frame,
                &mut app.targets,
                &mut pair,
                t,
                if wide { " × Сброс " } else { " × " },
                '\x1b',
                false,
            );
        }
        if inside.height >= 9 {
            inside.y += 1;
            inside.height -= 1;
        }
    }
    if p == Patch && c.active() && file.is_some() && inside.height >= 4 {
        frame.render_widget(
            format!("  {caption}").fg(t.alt),
            Rect::new(inside.x, inside.y, inside.width, 1),
        );
        inside.y += 1;
        inside.height -= 1;
    }
    if matches!(p, Files | Patch) && inside.height >= 3 {
        let [body, mut strip] = Layout::vertical([Min(1), Length(1)]).areas(inside);
        inside = body;
        if p == Files {
            if c.active() {
                let paired = c.paired();
                if paired {
                    button(
                        frame,
                        &mut app.targets,
                        &mut strip,
                        t,
                        " X ⇄ Сменить ",
                        'x',
                        false,
                    );
                }
                button(
                    frame,
                    &mut app.targets,
                    &mut strip,
                    t,
                    " Esc Выйти ",
                    '\x1b',
                    true,
                );
            } else if app.file().is_some_and(|f| f.code == "U") {
                button(
                    frame,
                    &mut app.targets,
                    &mut strip,
                    t,
                    " Решить конфликт ",
                    ' ',
                    true,
                );
            } else {
                let all = if count == len && len > 0 {
                    " Снять все "
                } else {
                    " Выбрать все "
                };
                let all = if strip.width < 27 {
                    if count == len && len > 0 {
                        " Снять "
                    } else {
                        " Все "
                    }
                } else {
                    all
                };
                button(frame, &mut app.targets, &mut strip, t, all, '*', false);
                button(
                    frame,
                    &mut app.targets,
                    &mut strip,
                    t,
                    &format!(" Коммит - {count} "),
                    'c',
                    true,
                );
            }
        } else if app.file().is_some_and(|f| f.code == "U") {
            button(
                frame,
                &mut app.targets,
                &mut strip,
                t,
                " Space Открыть редактор конфликта ",
                ' ',
                true,
            );
        } else if let Some(delta) = file {
            let total = app.patch.files.len();
            let working = app.file().map(|f| f.mode == "staged");
            let text = if c.active() {
                caption
            } else if working == Some(true) {
                "В индексе".into()
            } else {
                "В рабочей копии".into()
            };
            let hint = Line::from(vec![
                format!(" +{} ", delta.added).fg(t.add),
                format!("−{} ", delta.removed).fg(t.del),
                text.fg(t.dim),
            ]);
            let controls = 14
                + if total > 1 { 18 } else { 0 }
                + if app.hunk_index().is_some() { 15 } else { 0 }
                + if working.is_some() || (app.pro && !app.comparison.paired()) {
                    14
                } else {
                    0
                };
            let w = (hint.width() as u16).min(strip.width.saturating_sub(controls));
            frame.render_widget(hint, Rect::new(strip.x, strip.y, w, 1));
            strip.x += w + 1;
            strip.width = strip.width.saturating_sub(w + 1);
            if total > 1 {
                button(
                    frame,
                    &mut app.targets,
                    &mut strip,
                    t,
                    &format!(" Файл {}/{} -> ", app.cursor[2] + 1, total),
                    'n',
                    false,
                );
            }
            if let Some(index) = app.hunk_index() {
                button(
                    frame,
                    &mut app.targets,
                    &mut strip,
                    t,
                    &format!(" U блок {}/{} ", index + 1, app.patch.hunks.len()),
                    'u',
                    false,
                );
            }
            if let Some(staged) = working {
                button(
                    frame,
                    &mut app.targets,
                    &mut strip,
                    t,
                    if staged {
                        " Снять "
                    } else {
                        " В индекс "
                    },
                    ' ',
                    false,
                );
            } else if app.pro && !app.comparison.paired() {
                button(
                    frame,
                    &mut app.targets,
                    &mut strip,
                    t,
                    " Cherry-pick ",
                    'y',
                    false,
                );
            }
            button(
                frame,
                &mut app.targets,
                &mut strip,
                t,
                if app.zoom {
                    " Esc Назад "
                } else {
                    " Z Развернуть "
                },
                'z',
                false,
            );
        } else if !c.active() && !app.diff.loading() {
            button(
                frame,
                &mut app.targets,
                &mut strip,
                t,
                " Перейти к истории ",
                '2',
                false,
            );
        }
    }
    let page = inside.height as usize;
    app.page[idx] = page.max(1);
    let first = if p == Patch {
        app.cursor[idx]
    } else {
        app.cursor[idx]
            .saturating_sub(page / 2)
            .min(len.saturating_sub(page))
    };
    let end = (first + page).min(if p == Patch {
        app.patch.end(app.cursor[2])
    } else {
        len
    });
    let mut lanes = 1;
    if p == History {
        if let Some(repo) = &app.repo {
            lanes = repo
                .commits
                .iter()
                .map(|c| c.lane + 1)
                .max()
                .unwrap_or(1)
                .min(10);
        }
    }
    let mut y = inside.y;
    let mut parent = None;
    let first = if p == Projects {
        app.cursor[0]
            .saturating_sub(page / 4)
            .min(len.saturating_sub(page / 2))
    } else {
        first
    };
    for n in first..if p == Projects { len } else { end } {
        if p == Projects && page >= 2 {
            let path = &app.projects[app.indices[0][n]].path;
            let group = Path::new(path)
                .parent()
                .and_then(Path::to_str)
                .unwrap_or_default();
            if parent != Some(group) {
                if y + 1 >= inside.bottom() {
                    break;
                }
                let folder = format!("{}/", group.replace('\\', "/"));
                let name = format!(
                    " ▾ {}",
                    tail(&folder, inside.width.saturating_sub(3) as usize)
                );
                frame.render_widget(name.fg(t.dim), Rect::new(inside.x, y, inside.width, 1));
                parent = Some(group);
                y += 1;
            }
        }
        if y >= inside.bottom() {
            break;
        }
        let area = Rect::new(inside.x, y, inside.width, 1);
        y += 1;
        let mut line = Paragraph::new(row(app, p, n, t, inside.width, lanes));
        if p == Patch {
            line = line.scroll((0, app.patch.left as u16));
            if let Some(i) = app.hunk_index() {
                if n == app.patch.hunks[i] {
                    line = line.bg(t.selection).bold();
                }
                if app.patch.hunks.contains(&n) {
                    app.targets.push((area, Target::Row(p, n)));
                }
            }
        } else {
            if n == app.cursor[idx] {
                line = line.bg(t.selection).bold();
            }
            app.targets.push((area, Target::Row(p, n)));
            let hit = Rect::new(area.x + 1, area.y, 3, 1);
            if p == History {
                app.targets.push((hit, Target::Pin(n)))
            }
            if p == Files && !app.comparison.active() {
                app.targets.push((hit, Target::Check(n)))
            }
        }
        frame.render_widget(line, area);
    }
    if len == 0 {
        let text = match p {
            Projects if app.scanning() => " Сканирование...",
            Projects if app.queries[0].is_empty() => " I  Создать Git в корне",
            Projects => " Совпадений нет",
            _ if app.repo.is_none() => " Выберите проект в панели 1",
            History if !app.queries[1].is_empty() => " Совпадений нет",
            History => " Пока нет коммитов",
            Files if !c.active() => " Нет изменений",
            Files | Patch if app.diff.loading() => " Загрузка изменений...",
            Files | Patch if app.diff.error.is_some() => {
                let error = clean(app.diff.error.as_deref().unwrap_or_default());
                frame.render_widget(
                    Paragraph::new(error).fg(t.warn).wrap(Default::default()),
                    inside,
                );
                return;
            }
            _ => " Нет различий",
        };
        frame.render_widget(Paragraph::new(text).fg(t.dim), inside);
    }
}

fn actions(frame: &mut Frame, app: &mut App, mut area: Rect, t: Palette, keys: &[(char, &str)]) {
    for &(key, label) in keys {
        let line = Line::from(vec![
            format!(
                " {} ",
                if key == '\x1b' {
                    "Esc".to_owned()
                } else if key == ' ' {
                    "Space".to_owned()
                } else {
                    key.to_ascii_uppercase().to_string()
                }
            )
            .fg(t.bg)
            .bg(t.key)
            .bold(),
            format!(" {label}  ").fg(t.fg),
        ]);
        let w = line.width() as u16;
        if w > area.width {
            continue;
        }
        let button = Rect::new(area.x, area.y, w, 1);
        frame.render_widget(line, button);
        app.targets.push((
            button,
            if key == '\x1b' {
                Target::Escape
            } else {
                Target::Key(key)
            },
        ));
        area.x += w;
        area.width -= w;
    }
}

fn dialog(frame: &mut Frame, app: &App, t: Palette, prompt: Prompt) {
    let area = frame.area();
    let w = area.width.min(78);
    let h = area.height.min(if prompt == Prompt::Help { 14 } else { 7 });
    let rect = Rect::new((area.width - w) / 2, (area.height - h) / 2, w, h);
    frame.render_widget(Clear, rect);
    let (title, hint) = match prompt {
        Prompt::Help => ("Клавиши - Esc закрыть", String::new()),
        Prompt::InitPath => (
            "Создать Git - путь",
            "Полный путь к существующей папке - Enter далее".into(),
        ),
        Prompt::All => {
            let (stage, files) = app.all();
            (
                if stage {
                    "Добавить все в индекс"
                } else {
                    "Снять все из индекса"
                },
                format!("{} файлов - Enter подтвердить - Esc отмена", files.len()),
            )
        }
        Prompt::Hunk => {
            let label = if app.file().is_some_and(|f| f.mode == "staged") {
                "Снять блок с индекса"
            } else {
                "Добавить блок в индекс"
            };
            let i = app.hunk_index().unwrap_or_default();
            (
                label,
                format!(
                    "Блок {} - {} - {}",
                    i + 1,
                    app.file().map_or_else(String::new, |f| clean(&f.name)),
                    clean(&app.patch.lines[app.patch.hunks[i]])
                ),
            )
        }
        Prompt::ShaPair if app.diff.manual() => (
            "Сравнение любых коммитов",
            "Загрузка изменений... Esc отменить".into(),
        ),
        Prompt::ShaPair => (
            "Сравнение любых коммитов",
            "Два полных SHA через пробел - Enter сравнить - Esc отмена".into(),
        ),
        Prompt::Project => (
            "Найти проект",
            "Имя, путь или ветка - Enter применить - Esc отмена".into(),
        ),
        Prompt::HistorySearch => (
            "Поиск по истории",
            "SHA, автор, метка, заголовок - Enter применить - Esc отмена".into(),
        ),
        Prompt::Init => (
            "Создать Git - введите имя первой ветки, например main - Enter",
            clean(&app.init_path),
        ),
        Prompt::CommitMessage => (
            "Коммит всего индекса - Enter принять - Esc отмена",
            app.repo
                .as_ref()
                .map_or_else(String::new, |r| clean(&r.path)),
        ),
    };
    let block = Block::bordered()
        .title(format!(" {title} "))
        .fg(t.key)
        .bg(t.bg);
    let inner = block.inner(rect);
    frame.render_widget(block, rect);
    if prompt == Prompt::Help {
        frame.render_widget(
            Paragraph::new(
                " 1–4, Tab    Переключить панель      ↑↓, PgUp/PgDn  Перемещение
 /           Поиск проектов          H              Поиск коммитов
 Enter       Открыть проект, коммит или файл
 A / B       Пометить коммиты в графе для сравнения
 X           Поменять A и B          Esc            Назад, сбросить
 Space       Добавить файл в индекс / убрать из индекса
 C           Коммит индекса          I              Создать Git в корне
 Z           Diff во весь экран      ← ->            Прокрутка diff
 T Следующая тема   F7 Все темы   O Режим   F8 Путь к Git
 G Git   S Сервер   F5 Обновить   F6 Оболочка   L История файла   Q Выход
 F2 Извлечь сведения о ветках   F3 Вытянуть   F4 или P Отправить
 R PR/MR   F Git Flow   Y Cherry-pick   W GUI   D два SHA",
            )
            .fg(t.fg),
            inner,
        );
    } else {
        let [hints, field, error] = Layout::vertical([Length(2), Length(1), Min(0)]).areas(inner);
        frame.render_widget(
            Paragraph::new(hint).wrap(Default::default()).fg(t.fg),
            hints,
        );
        let value = if matches!(prompt, Prompt::Hunk | Prompt::All) {
            Line::from(" Enter подтвердить - Esc отмена")
        } else {
            Line::from(format!(" › {}█", clean(&app.input)))
        };
        let offset = value.width().saturating_sub(field.width as usize);
        frame.render_widget(
            Paragraph::new(value)
                .fg(t.key)
                .bg(t.selection)
                .scroll((0, offset as u16)),
            field,
        );
        frame.render_widget(
            Paragraph::new(clean(&app.notice))
                .fg(t.del)
                .wrap(Default::default()),
            error,
        );
    }
}

fn workspace(area: Rect, main: Rect, big: bool) -> Option<[Rect; 4]> {
    // Most terminal cells are about twice as tall as they are wide.
    // Measure the whole window, not the space left after drawing the toolbar.
    if area.width >= 56 && area.height >= 34 && area.height.saturating_mul(2) > area.width {
        let [top, history, patch] = Layout::vertical([Percentage(25), Percentage(35), Min(0)])
            .spacing(1)
            .areas(main);
        let [projects, files] = Layout::horizontal([Percentage(50), Min(0)])
            .spacing(1)
            .areas(top);
        return Some([projects, history, files, patch]);
    }
    if area.width < 76 || area.height < 17 {
        return None;
    }
    let [left, right] = Layout::horizontal([Percentage(28), Min(0)])
        .spacing(1)
        .areas(main);
    let grid = Layout::vertical([Percentage(52), Min(0)]).spacing(if big { 1 } else { 0 });
    let [projects, files] = grid.areas(left);
    let [history, patch] = grid.areas(right);
    Some([projects, history, files, patch])
}

pub fn draw(frame: &mut Frame, app: &mut App) {
    app.targets.clear();
    let t = palette(app.picker.as_ref().map_or(app.theme, |p| p.selected));
    let area = frame.area();
    frame.render_widget(Block::default().style(Style::new().bg(t.bg).fg(t.fg)), area);
    if area.width < 26 || area.height < 8 {
        frame.render_widget(Paragraph::new("EGit - 26×8 минимум").fg(t.key), area);
        return;
    }
    if let Some(editor) = &app.editor {
        conflict(frame, editor, &app.notice, t);
        return;
    }
    let big = area.height >= 31 && area.width >= 100;
    let [header, main, status, buttons] = Layout::vertical([
        Length(if big { 3 } else { 2 }),
        Min(0),
        Length(1),
        Length(1),
    ])
    .areas(area);
    let [brand, context, activity, mut controls] = Layout::horizontal([
        Length(7),
        Min(4),
        Length(if area.width >= 125 { 23 } else { 0 }),
        Length(if area.width >= 100 {
            63
        } else if area.width >= 70 {
            35
        } else {
            0
        }),
    ])
    .areas(header);
    frame.render_widget(" EGit ".fg(t.key).bold(), brand);
    let r = app.repo.as_ref();
    let path = r.map_or(&app.root, |r| &r.path);
    // Keep the repository name and a gutter before the activity chart.
    let path_width = context.width.saturating_sub(2) as usize;
    let path = tail(path, path_width);
    let label = r.map_or("Проекты", |r| r.branch.as_str());
    let sync_visible = !app.zoom && r.is_some() && area.width >= 80;
    let label_width = if sync_visible && controls.width < 63 {
        context.width.saturating_sub(28)
    } else if controls.width == 0 {
        context.width.saturating_sub(13)
    } else {
        context.width
    };
    let label = fit(label, label_width.saturating_sub(3) as usize);
    frame.render_widget(
        Paragraph::new(vec![
            Line::from(path.fg(t.key).bold()),
            Line::from(vec!["└─ ".fg(t.dim), label.fg(t.add)]),
        ]),
        context,
    );
    if activity.width > 0 && r.is_some() {
        frame.render_widget(
            Paragraph::new(vec![
                Line::from("Коммиты - 21 день".fg(t.dim)),
                Line::from(app.activity.as_str().fg(t.add)),
            ]),
            activity,
        );
    }
    if !app.zoom {
        let w = 13;
        let pos = Rect::new(header.right() - w, header.y + 1, w, 1);
        frame.render_widget(" F7 Все темы ".fg(t.key).bg(t.selection), pos);
        app.targets.push((pos, Target::Themes));
        if controls.width > 0 {
            let pos = Rect::new(header.right() - 29, header.y + 1, 15, 1);
            frame.render_widget(" F8 Путь к Git ".fg(t.key).bg(t.selection), pos);
            app.targets.push((pos, Target::GitPath));
        }
    }
    if sync_visible {
        let mut x = header.right() - 63;
        for (key, label) in [(2, " Извлечь "), (3, " Вытянуть "), (4, " Отправить ")]
        {
            let w = Span::raw(label).width() as u16;
            let pos = Rect::new(x, header.y + 1, w, 1);
            frame.render_widget(label.fg(t.key).bg(t.selection), pos);
            app.targets.push((pos, Target::Sync(key)));
            x += w + 1;
        }
    }
    if controls.width >= 63 {
        button(
            frame,
            &mut app.targets,
            &mut controls,
            t,
            " + Создать Git ",
            'i',
            false,
        );
        button(
            frame,
            &mut app.targets,
            &mut controls,
            t,
            " Сервер ",
            's',
            false,
        );
    }
    button(
        frame,
        &mut app.targets,
        &mut controls,
        t,
        if app.pro {
            " Профи ⇄ "
        } else {
            " Лёгкий ⇄ "
        },
        'o',
        false,
    );
    button(
        frame,
        &mut app.targets,
        &mut controls,
        t,
        &format!(" {} ", t.name),
        't',
        false,
    );
    button(
        frame,
        &mut app.targets,
        &mut controls,
        t,
        " GUI ",
        'w',
        false,
    );
    if app.zoom {
        panel(frame, app, Patch, area, t);
    } else if let Some(panels) = workspace(area, main, big) {
        for (p, rect) in PANELS.into_iter().zip(panels) {
            panel(frame, app, p, rect, t);
        }
    } else {
        panel(frame, app, app.focus, main, t);
    }
    if !app.zoom {
        let [live, msg, _, clock] =
            Layout::horizontal([Length(8), Min(0), Length(1), Length(9)]).areas(status);
        frame.render_widget(" ● GIT ".fg(t.key).bold(), live);
        let notice = if !app.notice.is_empty() {
            clean(&app.notice).fg(t.warn)
        } else if app.scanning() {
            format!("Поиск репозиториев - {}", clean(&app.root)).fg(t.key)
        } else if app.focus == Projects {
            clean(app.selected_project().map_or(&app.root, |p| &p.path)).fg(t.dim)
        } else if app.comparison.pinned() && !app.comparison.paired() {
            let slot = if app.comparison.a.is_empty() {
                "A"
            } else {
                "B"
            };
            format!("Выберите второй коммит - {slot} или Enter - H поиск - Esc сброс").fg(t.key)
        } else if !app.comparison.single.is_empty() {
            "Tab файлы коммита - N следующий файл - 3 рабочая копия"
                .to_owned()
                .fg(t.dim)
        } else {
            "Локальная сессия - G команды - F5 обновить - Q выход"
                .to_owned()
                .fg(t.dim)
        };
        frame.render_widget(notice, msg);
        frame.render_widget(Local::now().format("%H:%M:%S").to_string().fg(t.dim), clock);
        let mut keys = if app.comparison.paired() {
            vec![
                ('h', "История"),
                ('a', "Начало"),
                ('b', "Конец"),
                ('x', "Поменять"),
                ('z', "Развернуть"),
                ('\x1b', "Выйти"),
            ]
        } else if app.focus == History || app.comparison.active() || app.comparison.pinned() {
            vec![
                ('h', "История"),
                ('a', "Начало"),
                ('b', "Конец"),
                ('d', "Два SHA"),
                ('z', "Развернуть"),
                ('y', "Cherry-pick"),
                ('?', "Клавиши"),
            ]
        } else {
            vec![
                ('/', "Найти"),
                (' ', "Индекс"),
                ('c', "Коммит"),
                ('p', "Отправить"),
                ('f', "Git Flow"),
                ('r', "PR / MR"),
                ('y', "Cherry-pick"),
                ('?', "Клавиши"),
            ]
        };
        if !app.pro {
            keys.retain(|(k, _)| !matches!(k, ' ' | 'y'));
        }
        actions(frame, app, buttons, t, &keys);
    }
    if let Some(prompt) = app
        .prompt
        .filter(|v| !matches!(v, Prompt::Project | Prompt::HistorySearch))
    {
        app.targets.clear();
        dialog(frame, app, t, prompt);
    }
    if app.commands.step != crate::commands::Step::Closed {
        commands(frame, app, t);
    }
    if let Some(picker) = &mut app.picker {
        app.targets.clear();
        picker.draw(frame, &mut app.targets, t);
    }
}

fn commands(frame: &mut Frame, app: &mut App, t: Palette) {
    app.targets.clear();
    use crate::commands::Step::*;
    let cmd = &app.commands;
    let items = cmd.items(app.pro);
    let (op, desc, labels) = items[cmd.cursor];
    let area = frame.area();
    let w = if cmd.session.is_some() {
        area.width
    } else {
        area.width.min(92)
    };
    let h = area.height.min(if cmd.step == Menu {
        items.len() as u16 + 5
    } else if cmd.step == Choose {
        area.height
    } else if matches!(cmd.step, Result | Preview) {
        24
    } else {
        15
    });
    let rect = Rect::new((area.width - w) / 2, (area.height - h) / 2, w, h);
    frame.render_widget(Clear, rect);
    let heading = if cmd.step == Menu {
        if cmd.flow {
            " Git Flow ".into()
        } else if cmd.host {
            " Сервер - GitHub / GitLab / Forgejo ".to_owned()
        } else if app.pro {
            " Git - Профи ".to_owned()
        } else {
            " Git - Лёгкий - O для всех команд после выхода ".to_owned()
        }
    } else if matches!(cmd.step, Preview | Previewing) {
        " Проверка слияния ".to_owned()
    } else {
        format!(" {op} - {desc} ")
    };
    let block = Block::bordered().title(heading).fg(t.key).bg(t.bg);
    let [body, error, hint] =
        Layout::vertical([Min(1), Length(2), Length(1)]).areas(block.inner(rect));
    frame.render_widget(block, rect);
    let footer = match cmd.step {
        Menu => {
            let first = cmd
                .cursor
                .saturating_sub((body.height as usize) / 2)
                .min(items.len().saturating_sub(body.height as usize));
            for (i, (name, desc, _)) in items
                .iter()
                .enumerate()
                .skip(first)
                .take(body.height as usize)
            {
                let row = Rect::new(body.x, body.y + (i - first) as u16, body.width, 1);
                app.targets.push((row, Target::Menu(i)));
                let mut line = Paragraph::new(Line::from(vec![
                    format!(" {name:13} ").fg(t.key),
                    desc.to_string().fg(t.fg),
                ]));
                if i == cmd.cursor {
                    line = line.bg(t.selection).bold();
                }
                frame.render_widget(line, row);
            }
            " ↑↓ выбрать - Enter открыть - Esc закрыть"
        }
        Form if op == "git-path" => {
            let [label, field, info] = Layout::vertical([Length(1), Length(1), Min(1)]).areas(body);
            let [title, auto] = Layout::horizontal([Min(1), Length(10)]).areas(label);
            frame.render_widget(" Путь к Git".fg(t.dim), title);
            frame.render_widget(" F2 Авто ".fg(t.key).bg(t.selection), auto);
            app.targets.push((auto, Target::GitAuto));
            let path = &cmd.fields[0];
            let value = if path.is_empty() {
                " █ Автоматически".into()
            } else {
                format!(" {}█", tail(path, field.width.saturating_sub(2) as usize))
            };
            frame.render_widget(value.fg(t.key).bg(t.selection), field);
            let rows = std::iter::once(Line::from(" Сейчас используется".fg(t.dim)))
                .chain(
                    cmd.context
                        .lines()
                        .map(|line| Line::from(format!(" {}", clean(line)).fg(t.fg))),
                )
                .chain([Line::from(
                    " Выбирайте только доверенный файл Git.".fg(t.warn),
                )])
                .collect::<Vec<_>>();
            frame.render_widget(Paragraph::new(rows).wrap(Default::default()), info);
            " Enter запустить Git --version - Esc назад"
        }
        Form => {
            let first = cmd
                .field
                .saturating_sub((body.height / 2).saturating_sub(1) as usize);
            for (i, label) in labels
                .iter()
                .enumerate()
                .skip(first)
                .take((body.height / 2) as usize)
            {
                let y = body.y + 2 * (i - first) as u16;
                app.targets
                    .push((Rect::new(body.x, y, body.width, 2), Target::Field(i)));
                frame.render_widget(
                    format!(" {label}").fg(t.dim),
                    Rect::new(body.x, y, body.width, 1),
                );
                let active = i == cmd.field;
                if cmd.host && i == 0 && body.width >= 25 {
                    let mut x = body.x;
                    for (n, provider) in crate::commands::PROVIDERS.iter().enumerate() {
                        let label = format!(" {provider} ");
                        let tab = Rect::new(x, y + 1, label.len() as u16, 1);
                        app.targets.push((tab, Target::Provider(n)));
                        let text = if *provider == cmd.fields[0] {
                            if active {
                                label.fg(t.bg).bg(t.key).bold()
                            } else {
                                label.fg(t.key).bg(t.selection).bold()
                            }
                        } else {
                            label.fg(t.fg)
                        };
                        frame.render_widget(text, tab);
                        x += tab.width;
                    }
                    continue;
                }
                let value = Line::from(format!(
                    " › {}{}",
                    clean(&cmd.fields[i]),
                    if active { "█" } else { "" }
                ));
                let offset = value.width().saturating_sub(body.width as usize);
                let mut field = Paragraph::new(value).fg(t.fg).scroll((0, offset as u16));
                if active {
                    field = field.fg(t.key).bg(t.selection);
                }
                frame.render_widget(field, Rect::new(body.x, y + 1, body.width, 1));
            }
            if op == "login" && body.height >= 5 {
                frame.render_widget(
                    Paragraph::new(" Свой сервер? В меню S выберите configure. Для проверки подключения выберите whoami.")
                        .fg(t.dim)
                        .wrap(Default::default()),
                    Rect::new(body.x, body.y + 3, body.width, body.height - 3),
                );
            }
            if op == "default-ui" {
                " ← -> оболочка - Enter далее - Esc назад"
            } else if op == "seed" {
                " ← -> шаблон - Enter далее - Esc назад"
            } else if cmd.host && cmd.field == 0 {
                " ← -> сервис - Enter далее - Esc назад"
            } else {
                " ↑↓ поле - Enter далее - Esc назад"
            }
        }
        Choose => {
            let Some(session) = &cmd.session else { return };
            let [header, list] = Layout::vertical([Length(1), Min(1)]).areas(body);
            frame.render_widget(clean(&session.describe()).fg(t.key).bold(), header);
            let n = list.height as usize;
            let first = session
                .row
                .saturating_sub(n / 2)
                .min(session.len().saturating_sub(n));
            for i in first..session.len().min(first + n) {
                let area = Rect::new(list.x, list.y + (i - first) as u16, list.width, 1);
                app.targets.push((area, Target::SelectLine(i)));
                let color = if let Some(patch) = &session.patch {
                    match patch.numbers[i] {
                        (Some(_), None) => t.del,
                        (None, Some(_)) => t.add,
                        (None, None) => t.dim,
                        _ => t.fg,
                    }
                } else if session.data["steps"][i]["action"] == "drop" {
                    t.del
                } else {
                    t.fg
                };
                let mut row = Paragraph::new(clean(&session.line(i)))
                    .fg(color)
                    .scroll((0, cmd.left));
                if session.row == i {
                    row = row.bg(t.selection).bold();
                }
                frame.render_widget(row, area);
            }
            if cmd.host {
                " ↑↓ строка - ←→ код - Enter комментировать"
            } else {
                " ↑↓ выбор - ←→ действие - [ ] переместить - Enter далее"
            }
        }
        Comment => {
            let Some(session) = &cmd.session else { return };
            let [header, code, input] =
                Layout::vertical([Length(1), Min(1), Length(1)]).areas(body);
            frame.render_widget(clean(&session.describe()).fg(t.key).bold(), header);
            frame.render_widget(
                Paragraph::new(clean(&session.line(session.row)))
                    .fg(t.fg)
                    .wrap(Default::default()),
                code,
            );
            let text = Line::from(format!(" › {}█", clean(&session.draft)));
            let left = text
                .width()
                .saturating_sub(input.width as usize)
                .min(u16::MAX as usize) as u16;
            frame.render_widget(
                Paragraph::new(text)
                    .fg(t.key)
                    .bg(t.selection)
                    .scroll((0, left)),
                input,
            );
            " Enter проверить отправку - Esc назад"
        }
        Confirm if op == "git-path" => {
            let prompt = if cmd.fields[0].is_empty() {
                " Включить автоматический поиск Git?"
            } else {
                " Сохранить выбранный путь к Git?"
            };
            let mut rows = vec![Line::from(prompt.fg(t.key).bold())];
            rows.extend(
                cmd.output
                    .lines()
                    .map(|line| Line::from(format!(" {}", clean(line)).fg(t.fg))),
            );
            frame.render_widget(Paragraph::new(rows).wrap(Default::default()), body);
            " Enter сохранить - Esc изменить"
        }
        Confirm => {
            let mut rows = Vec::new();
            if cmd.warning {
                rows.push(
                    Line::from(" Возможны конфликты. Продолжить?")
                        .fg(t.warn)
                        .bold(),
                );
            }
            rows.push(Line::from(clean(&cmd.context).fg(t.key).bold()));
            for (i, label) in labels.iter().enumerate() {
                rows.push(Line::from(format!(" {label} - {}", clean(&cmd.fields[i]))));
            }
            if let Some(session) = &cmd.session {
                rows.push(Line::from(clean(&session.describe()).fg(t.key)));
                if cmd.host {
                    rows.push(
                        Line::from(format!(" Опубликовать - {}", clean(&session.draft))).fg(t.warn),
                    );
                } else {
                    rows.push(Line::from(" Переписать историю текущей ветки?").fg(t.warn));
                }
            }
            let para = Paragraph::new(rows).fg(t.fg).wrap(Default::default());
            frame.render_widget(para, body);
            " Enter подтвердить выполнение - Esc назад"
        }
        Busy if op == "login" => {
            let message = if cmd.cancelling {
                "Отмена входа...".into()
            } else if cmd.output.is_empty() {
                "Подтвердите вход в браузере. Ожидаю ответ сервера...".into()
            } else {
                format!(
                    "{}\n\nПодтвердите вход в браузере. EGit проверит код автоматически.",
                    clean(&cmd.output)
                )
            };
            frame.render_widget(
                Paragraph::new(message)
                    .fg(t.key)
                    .bold()
                    .wrap(Default::default()),
                body,
            );
            " Вход через браузер"
        }
        Previewing => {
            frame.render_widget(" Проверяю слияние...".fg(t.key), body);
            " Дождитесь ответа"
        }
        GitInfo | GitCheck => {
            frame.render_widget(" Проверяю версию Git...".fg(t.key), body);
            " Дождитесь ответа"
        }
        Busy => {
            frame.render_widget(" Выполняется...".fg(t.key), body);
            " Дождитесь ответа"
        }
        Result if op == "blame" => {
            let lines = cmd
                .output
                .lines()
                .skip(cmd.scroll as usize)
                .take(body.height as usize)
                .map(|s| Line::from(clean(&s.replace('\t', "    "))))
                .collect::<Vec<_>>();
            frame.render_widget(Paragraph::new(lines).fg(t.fg).scroll((0, cmd.left)), body);
            " ↑↓ строки - ← -> код - Enter к командам - Esc назад"
        }
        Result | Preview => {
            let lines = cmd
                .output
                .lines()
                .map(|s| Line::from(clean(s)))
                .collect::<Vec<_>>();
            frame.render_widget(
                Paragraph::new(lines)
                    .fg(if cmd.warning { t.warn } else { t.fg })
                    .wrap(Default::default())
                    .scroll((cmd.scroll, 0)),
                body,
            );
            if cmd.step == Preview && cmd.warning {
                " F10 продолжить с риском - Esc вернуться"
            } else if cmd.step == Preview {
                " Enter далее - Esc вернуться"
            } else {
                " ↑↓ прокрутка - Enter к командам - Esc назад"
            }
        }
        Closed => return,
    };
    frame.render_widget(
        Paragraph::new(clean(&app.notice))
            .fg(t.del)
            .wrap(Default::default()),
        error,
    );
    let [help, mut actions] = Layout::horizontal([Min(1), Length(27)]).areas(hint);
    frame.render_widget(footer.fg(t.alt), help);
    if !cmd.busy() || (op == "login" && !cmd.cancelling) {
        button(
            frame,
            &mut app.targets,
            &mut actions,
            t,
            if cmd.step == Busy {
                " Esc Отменить "
            } else {
                " Esc Назад "
            },
            '\x1b',
            false,
        );
        if matches!(
            cmd.step,
            Form | Preview | Confirm | Result | Comment | Choose
        ) {
            let label = match cmd.step {
                Form if op == "git-path" => " Проверить ",
                Confirm if op == "git-path" => " Сохранить ",
                Preview if cmd.warning => " F10 С риском ",
                Form | Comment | Choose | Preview => " Далее ",
                Confirm => " Подтвердить ",
                _ => " К командам ",
            };
            let w = Span::raw(label).width() as u16;
            if w <= actions.width {
                actions.width = w;
                frame.render_widget(label.fg(t.bg).bg(t.key), actions);
                app.targets.push((actions, Target::Confirm));
            }
        }
    }
}

fn conflict(frame: &mut Frame, editor: &crate::conflict::Editor, notice: &str, t: Palette) {
    let [title, top, bottom, hint] = Layout::vertical([
        Length(1),
        Percentage(40),
        Min(3),
        Length(if frame.area().width < 74 { 4 } else { 2 }),
    ])
    .areas(frame.area());
    frame.render_widget(
        format!(" EGit - Конфликт - {}", clean(&editor.file)).fg(t.key),
        title,
    );
    let row = editor.content[..editor.cursor]
        .iter()
        .filter(|c| **c == '\n')
        .count();
    let col = editor.content[..editor.cursor]
        .iter()
        .rev()
        .take_while(|c| **c != '\n')
        .count();
    let sections = Layout::horizontal([Percentage(33), Percentage(34), Percentage(33)]).split(top);
    for (i, text) in editor.sources.iter().enumerate() {
        let block = Block::bordered()
            .border_style(t.line)
            .title([" F2 База ", " F3 Наши ", " F4 Их "][i].fg(t.fg));
        let area = sections[i];
        let lines = text
            .lines()
            .skip(row.saturating_sub(area.height as usize / 2))
            .take(area.height as usize)
            .map(|s| Line::from(clean(&s.replace('\t', "    "))))
            .collect::<Vec<_>>();
        frame.render_widget(Paragraph::new(lines).block(block), area);
    }
    let block = Block::bordered().border_style(t.key).title(format!(
        " Результат - {}:{} ",
        row + 1,
        col + 1
    ));
    let content = block.inner(bottom);
    frame.render_widget(block, bottom);
    let first = row.saturating_sub(content.height as usize / 2);
    let text = editor.text();
    for (i, s) in text
        .split('\n')
        .enumerate()
        .skip(first)
        .take(content.height as usize)
    {
        let rect = Rect::new(content.x, content.y + (i - first) as u16, content.width, 1);
        if i == row {
            let before = clean(
                &s.chars()
                    .take(col)
                    .collect::<String>()
                    .replace('\t', "    "),
            );
            let offset = Span::raw(&before)
                .width()
                .saturating_sub(content.width.saturating_sub(2) as usize);
            let after = clean(
                &s.chars()
                    .skip(col)
                    .collect::<String>()
                    .replace('\t', "    "),
            );
            frame.render_widget(
                Paragraph::new(Line::from(vec![before.into(), "▏".fg(t.key), after.into()]))
                    .scroll((0, offset.min(65535) as u16))
                    .bg(t.selection),
                rect,
            );
        } else {
            frame.render_widget(clean(&s.replace('\t', "    ")).fg(t.fg), rect);
        }
    }
    let label = match editor.confirm {
        Some(true) => "Сохранить результат и добавить в индекс? Enter да - Esc назад",
        Some(false) => "Отбросить правки? Enter да - Esc назад",
        None => "Блок F6 наши - F7 их - F8 оба - F9 следующий - Ctrl+Z отменить замену\nВесь файл F2/F3/F4 - F5 исходный - F10 сохранить - Esc назад",
    };
    let text = if notice.is_empty() {
        label.to_owned()
    } else {
        clean(notice)
    };
    frame.render_widget(
        Paragraph::new(text).wrap(Default::default()).fg(t.warn),
        hint,
    );
}
