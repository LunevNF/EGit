use crate::app::{
    App,
    Panel::{self, *},
    Prompt, Target, PANELS,
};
use crate::i18n::Label as L;
use chrono::{DateTime, Local};
use egit_core::{shell::CLASSIC_THEMES, themes::EXTRA_THEMES, Commit};
mod about;
mod audit;
mod files;
mod hub;
mod summary;
mod themes;
use crate::projects::Entry;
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
    let [key, alt, add, del, warn] = if matches!(bg, Color::Black) {
        [0x89a9cf, 0xaf9ac8, 0x82b9a2, 0xd08f98, 0xccac7e]
    } else {
        [0x214b78, 0x56336f, 0x145538, 0x872639, 0x683b06]
    };
    Palette {
        name,
        bg,
        fg,
        dim,
        key: rgb(key),
        add: rgb(add),
        del: rgb(del),
        alt: rgb(alt),
        line: if matches!(bg, Color::Black) {
            rgb(0x666666)
        } else {
            rgb(0x888888)
        },
        warn: rgb(warn),
        selection,
    }
}
const THEMES: [Palette; CLASSIC_THEMES.len()] = [
    Palette {
        name: "cyber",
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
        name: "matrix",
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
        "black-white",
        Color::Black,
        Color::White,
        rgb(0xbbbbbb),
        rgb(0x212121),
    ),
    mono(
        "white-black",
        Color::White,
        Color::Black,
        rgb(0x363636),
        rgb(0xc8c8c8),
    ),
];

fn palette(index: usize) -> Palette {
    if let Some(palette) = THEMES.get(index) {
        return Palette {
            name: [L::Cyber, L::Matrix, L::BlackWhite, L::WhiteBlack][index].get(),
            ..*palette
        };
    }
    let (id, _, [bg, panel, fg, muted, line, hot, alt, ok, del, warn]) =
        EXTRA_THEMES[index - THEMES.len()];
    Palette {
        name: match id {
            "abyss" => L::ThemeAbyss.get(),
            "aurora" => L::ThemeAurora.get(),
            "amber" => L::ThemeAmber.get(),
            "orchid" => L::ThemeOrchid.get(),
            "ruby" => L::ThemeRuby.get(),
            "forest" => L::ThemeForest.get(),
            "cobalt" => L::ThemeCobalt.get(),
            "copper" => L::ThemeCopper.get(),
            "graphite" => L::ThemeGraphite.get(),
            "plum" => L::ThemePlum.get(),
            "neon" => L::ThemeNeon.get(),
            "dune" => L::ThemeDune.get(),
            "fog" => L::ThemeFog.get(),
            "mint" => L::ThemeMint.get(),
            "ice" => L::ThemeIce.get(),
            "lavender" => L::ThemeLavender.get(),
            "peach" => L::ThemePeach.get(),
            "rose" => L::ThemeRose.get(),
            "olive" => L::ThemeOlive.get(),
            "china" => L::ThemeChina.get(),
            "obsidian" => L::ThemeObsidian.get(),
            "lagoon" => L::ThemeLagoon.get(),
            "wine" => L::ThemeWine.get(),
            "storm" => L::ThemeStorm.get(),
            "moss" => L::ThemeMoss.get(),
            "ember" => L::ThemeEmber.get(),
            "iris" => L::ThemeIris.get(),
            "carbon" => L::ThemeCarbon.get(),
            "fjord" => L::ThemeFjord.get(),
            "ultraviolet" => L::ThemeUltraviolet.get(),
            "matcha" => L::ThemeMatcha.get(),
            "midnight" => L::ThemeMidnight.get(),
            "espresso" => L::ThemeEspresso.get(),
            "raspberry" => L::ThemeRaspberry.get(),
            "petrol" => L::ThemePetrol.get(),
            "volcano" => L::ThemeVolcano.get(),
            "denim" => L::ThemeDenim.get(),
            "eclipse" => L::ThemeEclipse.get(),
            "jade" => L::ThemeJade.get(),
            "twilight" => L::ThemeTwilight.get(),
            "linen" => L::ThemeLinen.get(),
            "cloud" => L::ThemeCloud.get(),
            "pistachio" => L::ThemePistachio.get(),
            "lilac" => L::ThemeLilac.get(),
            "lemon" => L::ThemeLemon.get(),
            "seafoam" => L::ThemeSeafoam.get(),
            "clay" => L::ThemeClay.get(),
            "glacier" => L::ThemeGlacier.get(),
            "magnolia" => L::ThemeMagnolia.get(),
            "silver" => L::ThemeSilver.get(),
            _ => id,
        },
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
fn diagnostic_lines(value: &str, t: Palette) -> Vec<Line<'static>> {
    let (summary, detail) = value
        .split_once(egit_core::GIT_DETAIL)
        .unwrap_or((value, ""));
    let mut lines = vec![Line::from(clean(summary).fg(t.del))];
    if !detail.is_empty() {
        lines.extend(detail.lines().map(|line| Line::from(clean(line).fg(t.dim))));
    }
    lines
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
        if let Ok(date) = DateTime::parse_from_rfc3339(&c.date) {
            let days = (today - date.with_timezone(&Local).date_naive()).num_days();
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

fn row(
    app: &App,
    p: Panel,
    n: usize,
    t: Palette,
    width: u16,
    lanes: usize,
) -> (Line<'static>, Vec<(u16, u16)>) {
    let mut tag_hits = Vec::new();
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
            let row = &app.tree.rows[n];
            let levels = row.depth.min(w / 6);
            let w = w - 2 * levels;
            parts.push(app.tree.lines(n, levels).fg(t.dim));
            let project = match &row.entry {
                Entry::Repo(i) => &app.projects[*i],
                Entry::Folder {
                    path,
                    closed,
                    count,
                } => {
                    let name = path.file_name().unwrap_or_default().to_string_lossy();
                    let suffix = format!(" {}{count} ", app.tree.badge(path));
                    parts.push(if *closed {
                        "▸ ".fg(t.key)
                    } else {
                        "▾ ".fg(t.key)
                    });
                    let label = fit(&name, w.saturating_sub(3 + Span::raw(&suffix).width()));
                    parts.push(if app.tree.scope.as_ref() == Some(path) {
                        label.fg(t.key).bold()
                    } else {
                        label.fg(t.fg)
                    });
                    parts.push(suffix.fg(t.dim));
                    return (Line::from(parts), tag_hits);
                }
            };
            let active = app.repo.as_ref().filter(|r| r.path == project.path);
            parts.push(if let Some((closed, _)) = row.nested {
                if closed {
                    "▸ ".fg(t.key)
                } else {
                    "▾ ".fg(t.key)
                }
            } else if active.is_some() {
                "▶ ".fg(t.key)
            } else {
                "  ".fg(t.key)
            });
            let mut suffix = if let Some(r) = active {
                let state = if r.files.is_empty() {
                    "✓".fg(t.add)
                } else {
                    format!("± {}", r.files.len()).fg(t.warn)
                };
                let mut suffix = vec![state];
                let counts = sync_counts(r, t);
                if r.upstream_gone || r.upstream.is_none() {
                    let label = if r.upstream_gone {
                        L::Gone
                    } else if app.has_remote || app.origin {
                        L::Untracked
                    } else {
                        L::Local
                    };
                    suffix.push(format!(" {label}").fg(t.warn));
                }
                if w >= 10 + suffix[0].width() + counts.iter().map(Span::width).sum::<usize>() {
                    suffix.extend(counts);
                }
                suffix
            } else if let Some(status) = app.tree.snapshots.get(&project.path) {
                let mut suffix = vec![];
                if status.cached_at.is_some() {
                    suffix.push(format!("{} {} ", L::CachedStatus, status.changed).fg(t.warn));
                } else {
                    suffix.push(if status.changed == 0 {
                        "✓ ".fg(t.add)
                    } else {
                        format!("± {} ", status.changed).fg(t.warn)
                    });
                }
                if let Some(label) = crate::projects::status::tracking(status) {
                    suffix.push(format!("{label} ").fg(t.warn));
                }
                let mut counts = vec![];
                if !status.other_branches.is_empty() {
                    counts.push(format!("⎇ {} ", status.other_branches.len()).fg(t.alt));
                }
                if status.upstream.is_some() && !status.upstream_gone {
                    if status.behind > 0 {
                        counts.push(format!("↓ {} ", status.behind).fg(t.key));
                    }
                    if status.ahead > 0 {
                        counts.push(format!("↑ {} ", status.ahead).fg(t.add));
                    }
                }
                let used = suffix.iter().map(Span::width).sum::<usize>()
                    + counts.iter().map(Span::width).sum::<usize>();
                let date = if app.tree.sorted_by_activity() && project.activity > 0 && w >= 28 {
                    6
                } else {
                    0
                };
                let branch_width = Span::raw(&status.branch).width().min(12).min(w / 3);
                if w >= 10 + used + branch_width + date {
                    suffix.extend(counts);
                }
                suffix.push(fit(&status.branch, branch_width).fg(t.dim));
                suffix
            } else {
                vec![fit(&project.branch, 12.min(w / 3)).fg(t.dim)]
            };
            if app.tree.errors.contains_key(&project.path) {
                suffix.insert(0, "! ".fg(t.del).bold());
            }
            if app.tree.exclusions.show && app.tree.exclusions.excluded(&app.root, &project.path) {
                suffix.insert(0, "× ".fg(t.warn));
            }
            if let Some((_, count)) = row.nested {
                suffix.insert(0, format!("+{count} ").fg(t.key));
            }
            let badge = app.tree.badge(std::path::Path::new(&project.path));
            if !badge.is_empty() {
                suffix.insert(0, badge.fg(t.key));
            }
            if app.tree.sorted_by_activity() && project.activity > 0 && w >= 28 {
                if let Some(date) = chrono::DateTime::from_timestamp(project.activity as i64, 0) {
                    suffix.insert(
                        0,
                        format!("{} ", date.with_timezone(&Local).format("%m-%d")).fg(t.dim),
                    );
                }
            }
            let used = suffix.iter().map(Span::width).sum::<usize>();
            let badge = match project.provider.as_deref() {
                Some("github") => "GH ",
                Some("gitlab") => "GL ",
                Some("forgejo") => "FJ ",
                _ => "",
            };
            let width = w.saturating_sub(4 + used + badge.len()).max(7.min(w / 2));
            if !badge.is_empty() {
                parts.push(badge.fg(t.dim));
            }
            let label = if app.tree.feed() {
                tail(&project.path, width)
            } else {
                fit(&project.name, width)
            };
            parts.push(if active.is_some() {
                label.fg(t.key).bold()
            } else {
                label.into()
            });
            parts.append(&mut suffix);
        }
        History => {
            let Some(repo) = &app.repo else {
                return (Line::default(), tag_hits);
            };
            let c = &repo.commits[app.indices[1][n]];
            parts.push(if c.hash == app.comparison.a {
                "[A] ".fg(t.alt)
            } else if c.hash == app.comparison.b {
                "[B] ".fg(t.add)
            } else {
                "[ ] ".fg(t.dim)
            });
            if app.queries[1].is_empty() && app.history.order == 0 {
                parts.extend(graph(c, t, lanes));
            } else {
                parts.push("● ".fg(t.key));
            }
            parts.push(format!("{} ", short(&c.hash)).fg(t.key));
            if !c.refs.is_empty() && w > 45 {
                let names = c.refs.trim_start_matches("HEAD -> ").split(", ");
                let refs = names
                    .clone()
                    .find(|r| !r.starts_with("tag: "))
                    .unwrap_or("");
                let tags: Vec<_> = names.filter_map(|r| r.strip_prefix("tag: ")).collect();
                for name in tags.iter().take(2) {
                    let version = name.strip_prefix('v').unwrap_or(name);
                    let color = if version.split('.').count() == 3
                        && version.split('.').all(|segment| {
                            !segment.is_empty() && segment.bytes().all(|c| c.is_ascii_digit())
                        }) {
                        t.warn
                    } else if ["-rc", "-alpha", "-beta", "-pre"]
                        .iter()
                        .any(|marker| name.to_ascii_lowercase().contains(marker))
                    {
                        t.alt
                    } else {
                        t.key
                    };
                    let chip = format!(" #{} ", fit(name, w / 6).trim_end())
                        .fg(color)
                        .bg(t.selection);
                    let x = parts.iter().map(Span::width).sum::<usize>() as u16;
                    tag_hits.push((x, chip.width() as u16));
                    parts.push(chip);
                    parts.push(" ".into());
                }
                if tags.len() > 2 {
                    parts.push(format!("+{} ", tags.len() - 2).fg(t.warn));
                }
                let movement = app.branch_deltas.get(&c.hash);
                let refs = movement.map_or(refs, |m| m.0.as_str());
                if !refs.is_empty() {
                    let tag = fit(refs, w / 5).trim_end().to_owned();
                    parts.push(
                        format!(" {tag} ")
                            .fg([t.key, t.alt, t.add, t.warn][c.lane % 4])
                            .bg(t.selection),
                    );
                    parts.push(" ".into());
                }
                if let Some((_, behind, ahead)) = movement {
                    if *behind > 0 {
                        parts.push(format!("↓ {behind} ").fg(t.key));
                    }
                    if *ahead > 0 {
                        parts.push(format!("↑ {ahead} ").fg(t.add));
                    }
                }
            }
            let used = parts.iter().map(Span::width).sum::<usize>();
            let date = DateTime::parse_from_rfc3339(&c.date)
                .map(|d| {
                    d.with_timezone(&Local)
                        .format("%d.%m.%y %H:%M:%S")
                        .to_string()
                })
                .unwrap_or_else(|_| c.date.clone());
            let suffix = match w {
                120.. if !c.email.is_empty() => {
                    format!(
                        " {} {} {}",
                        fit(&c.author, 18),
                        fit(
                            if c.original_email.is_empty() {
                                &c.email
                            } else {
                                &c.original_email
                            },
                            28
                        ),
                        date
                    )
                }
                75.. => format!(" {} {}", fit(&c.author, 11), date),
                60.. => format!(" {date}"),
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
        Files => unreachable!("file views render multiple rows per entry"),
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
    (Line::from(parts), tag_hits)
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
        format!("{} → {}", short(&c.a), short(&c.b))
    } else {
        short(&c.single)
    };
    let (label, info) = match p {
        Projects => (
            L::Projects.get(),
            format!("{} / {}", app.tree.matches, app.projects.len()),
        ),
        History => {
            let suffix = if app.history_file.is_empty() {
                String::new()
            } else {
                format!("  {}", clean(&app.history_file))
            };
            (
                L::Graph.get(),
                format!(
                    "{}{suffix}",
                    app.history.count(r.map_or(0, |r| r.commits.len()), len)
                ),
            )
        }
        Files if c.active() => (
            L::Compare.get(),
            if c.paired() {
                format!("A → B  {}: {len}", L::Files)
            } else {
                format!("{caption}  {}: {len}", L::Files)
            },
        ),
        Files => (
            L::Changes.get(),
            format!(
                "{}: {len}  {}: {count}",
                L::Files,
                if app.pro {
                    L::Staged.get()
                } else {
                    L::Selected.get()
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
            title.push(L::MissingRef.get().fg(t.warn));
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
                if app.has_remote || app.origin {
                    L::Untracked.get()
                } else {
                    L::Local.get()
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
    if p == Files {
        files::toggle(frame, &mut app.targets, app.file_tree, area, t);
    }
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
        } else if search.width >= 18 {
            if search.width >= 32 {
                Span::raw(L::GroupTitle.get()).width() as u16 + 7
            } else {
                6
            }
        } else {
            0
        };
        let search = if p == History && search.width >= 48 && len > 0 {
            let label = format!(" E {} ", L::Actions);
            let wide = search.width >= 80;
            let label = if wide { &label } else { " E " };
            let [rest, menu] =
                Layout::horizontal([Min(0), Length(Span::raw(label).width() as u16)])
                    .spacing(1)
                    .areas(search);
            frame.render_widget(label.fg(t.key).bg(t.selection).bold(), menu);
            app.targets.push((menu, Target::HistoryMenu));
            rest
        } else {
            search
        };
        let search = if p == History && search.width >= 52 {
            let name = app.history.label();
            let [rest, sort] =
                Layout::horizontal([Min(0), Length(Span::raw(&name).width() as u16)])
                    .spacing(1)
                    .areas(search);
            frame.render_widget(name.fg(t.key).bg(t.selection), sort);
            app.targets.push((sort, Target::HistoryOrder));
            rest
        } else {
            search
        };
        let [strip, mut pair] = Layout::horizontal([Min(5), Length(pair_width)]).areas(search);
        let query = &app.queries[idx];
        let hint = if p == Projects {
            L::SearchProjects.get()
        } else {
            L::SearchLog.get()
        };
        frame.render_widget(
            Paragraph::new(Line::from(vec![
                if p == Projects {
                    " / ".fg(t.key)
                } else {
                    " H   ".fg(t.dim)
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
        if p == Projects && pair.width > 0 {
            let [menu, group] = Layout::horizontal([Length(3), Min(0)]).areas(pair);
            frame.render_widget(" E ".fg(t.key).bold(), menu);
            app.targets.push((menu, Target::Key('e')));
            pair = group;
            let label = if pair.width > 3 {
                format!(" U {} ", L::GroupTitle)
            } else {
                " U ".into()
            };
            frame.render_widget(label.fg(t.key).bold(), pair);
            app.targets.push((
                pair,
                Target::SummaryKey(crossterm::event::KeyCode::Char('u')),
            ));
        }
        if p == History && pair.width < 30 {
            for (key, label) in [('a', " A "), ('x', "⇄"), ('b', " B "), ('\x1b', " × ")] {
                button(frame, &mut app.targets, &mut pair, t, label, key, false);
            }
        } else if p == History {
            let wide = pair.width >= 42;
            let from = if c.a.is_empty() {
                L::From.get().to_string()
            } else {
                short(&c.a)
            };
            let to = if c.b.is_empty() {
                L::To.get().to_string()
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
                if wide { L::Reset.get() } else { " × " },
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
        let commits = r.map(|repo| repo.commits.as_slice()).unwrap_or_default();
        let endpoint = |hash: &str| {
            let name = commits
                .iter()
                .find(|row| row.hash == hash)
                .and_then(|row| row.refs.split(", ").next())
                .unwrap_or("")
                .trim_start_matches("HEAD -> ")
                .trim_start_matches("tag: ");
            if name.is_empty() {
                short(hash)
            } else {
                let width = (inside.width as usize / 2).saturating_sub(14).min(24);
                format!("{} {}", fit(name, width).trim_end(), short(hash))
            }
        };
        let direction = if c.paired() {
            format!("A {} → B {}", endpoint(&c.a), endpoint(&c.b))
        } else if let Some(parent) = commits
            .iter()
            .find(|row| row.hash == c.single)
            .and_then(|row| row.parents.first())
        {
            format!(
                "{} {} → {}",
                L::Parent,
                endpoint(parent),
                endpoint(&c.single)
            )
        } else {
            endpoint(&c.single)
        };
        frame.render_widget(
            format!("  {direction}").fg(t.alt),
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
                        L::SwapKey.get(),
                        'x',
                        false,
                    );
                }
                button(
                    frame,
                    &mut app.targets,
                    &mut strip,
                    t,
                    L::Exit.get(),
                    '\x1b',
                    true,
                );
            } else if app.file().is_some_and(|f| f.code == "U") {
                button(
                    frame,
                    &mut app.targets,
                    &mut strip,
                    t,
                    L::Resolve.get(),
                    ' ',
                    true,
                );
            } else {
                let all = if count == len && len > 0 {
                    L::UnstageAll.get()
                } else {
                    L::StageAll.get()
                };
                let all = if strip.width < 27 {
                    if count == len && len > 0 {
                        L::Unstage.get()
                    } else {
                        L::All.get()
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
                    &format!(" {}: {count} ", L::Commit),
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
                L::OpenEditor.get(),
                ' ',
                true,
            );
        } else if let Some(delta) = file {
            let total = app.patch.files.len();
            let working = app.file().map(|f| f.mode == "staged");
            let text = if c.active() {
                caption
            } else if working == Some(true) {
                L::Index.get().into()
            } else {
                L::Worktree.get().into()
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
                    &format!(
                        " {} {}/{} -> ",
                        L::File.get().trim(),
                        app.cursor[2] + 1,
                        total
                    ),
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
                    &format!(
                        " U {} {}/{} ",
                        L::Hunk.get().trim().to_lowercase(),
                        index + 1,
                        app.patch.hunks.len()
                    ),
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
                        L::Unstage.get()
                    } else {
                        L::Stage.get()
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
                    L::Back.get()
                } else {
                    L::ZoomKey.get()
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
                L::GoHistory.get(),
                '2',
                false,
            );
        }
    }
    if p == Projects && inside.height > 1 {
        if app.tree.visible != app.tree.matches
            || !app.tree.errors.is_empty()
            || !app.tree.snapshots.is_empty()
        {
            let mut cached = 0;
            let mut errors = 0;
            for &i in &app.indices[0] {
                let path = &app.projects[i].path;
                if app
                    .tree
                    .scope
                    .as_ref()
                    .is_some_and(|scope| !std::path::Path::new(path).starts_with(scope))
                {
                    continue;
                }
                if app.tree.errors.contains_key(path) {
                    errors += 1;
                }
                if app
                    .tree
                    .snapshots
                    .get(path)
                    .is_some_and(|s| s.cached_at.is_some())
                {
                    cached += 1;
                }
            }
            let mut labels = vec![];
            if errors > 0 {
                labels.push(format!(" {} {errors}", L::Error).fg(t.del));
            }
            if cached > 0 {
                labels.push(format!(" {} {cached}", L::CachedStatus).fg(t.warn));
            }
            let diagnostics = !labels.is_empty();
            if diagnostics {
                labels.insert(0, " !".fg(t.key).bold());
                if app.focus == Projects {
                    if let Some(reason) = app
                        .selected_project()
                        .and_then(|p| app.tree.errors.get(&p.path))
                    {
                        if !reason.contains(egit_core::GIT_DETAIL) {
                            labels.insert(1, format!(" {} ", clean(reason)).fg(t.del));
                        }
                    }
                }
            }
            if app.tree.visible != app.tree.matches {
                labels.push(
                    format!(
                        " {} {}/{}",
                        L::VisibleRepos,
                        app.tree.visible,
                        app.tree.matches
                    )
                    .fg(t.dim),
                );
            }
            if !labels.is_empty() {
                let [strip, body] = Layout::vertical([Length(1), Min(0)]).areas(inside);
                frame.render_widget(Line::from(labels), strip);
                if diagnostics {
                    app.targets.push((strip, Target::Diagnostics));
                }
                inside = body;
            }
        }
        if let Some(scan) = &app.scan {
            let [strip, body] = Layout::vertical([Length(1), Min(0)]).areas(inside);
            let caption = format!(" F11 {}  {}", L::StopScan, scan.found);
            frame.render_widget(caption.fg(t.key).bold(), strip);
            app.targets.push((strip, Target::Sync(11)));
            inside = body;
        }
    }
    if p == Files && len > 0 {
        files::draw(frame, app, inside, t);
        return;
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
    for n in first..end {
        if y >= inside.bottom() {
            break;
        }
        let area = Rect::new(inside.x, y, inside.width, 1);
        y += 1;
        let (content, tag_hits) = row(app, p, n, t, inside.width, lanes);
        let mut line = Paragraph::new(content);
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
            if p == Projects && app.tree.rows[n].nested.is_some() {
                let left = 1 + 2 * app.tree.rows[n].depth.min(area.width as usize / 6) as u16;
                if area.width >= left + 2 {
                    app.targets.push((
                        Rect::new(area.x + left, area.y, 2, 1),
                        Target::ProjectFold(n),
                    ));
                }
            }
            if p == Projects && matches!(app.tree.rows[n].entry, Entry::Folder { .. }) {
                let left = 3 + 2 * app.tree.rows[n].depth.min(area.width as usize / 6) as u16;
                if area.width > left {
                    app.targets.push((
                        Rect::new(area.x + left, y - 1, area.width - left, 1),
                        Target::ProjectScope(n),
                    ));
                }
            }
            if p == History {
                app.targets.push((hit, Target::Pin(n)));
                for (i, (x, w)) in tag_hits.into_iter().enumerate() {
                    let area = Rect::new(
                        area.x.saturating_add(x),
                        area.y,
                        w.min(area.width.saturating_sub(x)),
                        1,
                    );
                    app.targets.push((area, Target::HistoryTag(n, i)));
                }
            }
        }
        frame.render_widget(line, area);
    }
    if len == 0 {
        let text = match p {
            Projects if app.scanning() => L::Scanning.get(),
            Projects
                if app.tree.settings.mode != egit_core::shell::ExplorerMode::Folders
                    && app.queries[0].is_empty() =>
            {
                L::NoMarks.get()
            }
            Projects if app.queries[0].is_empty() => L::InitHere.get(),
            Projects => L::NoMatches.get(),
            _ if app.repo.is_none() => L::ChooseProject.get(),
            History if !app.queries[1].is_empty() => L::NoMatches.get(),
            History => L::NoCommits.get(),
            Files if !c.active() => L::NoChanges.get(),
            Files | Patch if app.diff.loading() => L::Loading.get(),
            Files | Patch if app.diff.error.is_some() => {
                let error = diagnostic_lines(app.diff.error.as_deref().unwrap_or_default(), t);
                frame.render_widget(
                    Paragraph::new(error).fg(t.warn).wrap(Default::default()),
                    inside,
                );
                return;
            }
            _ => L::NoDiff.get(),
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
        Prompt::Help => (L::KeyHelp.get(), String::new()),
        Prompt::InitPath => (L::InitPath.get(), L::InitHint.get().into()),
        Prompt::ShaPair if app.diff.manual() => (L::Pair.get(), L::LoadingPair.get().into()),
        Prompt::ShaPair => (L::Pair.get(), L::PairHint.get().into()),
        Prompt::Project => (L::FindProject.get(), L::ProjectHint.get().into()),
        Prompt::HistorySearch => (L::FindHistory.get(), L::HistoryHint.get().into()),
        Prompt::Init => (L::InitBranch.get(), clean(&app.init_path)),
        Prompt::CommitMessage => (
            L::CommitPrompt.get(),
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
            Paragraph::new(format!(
                " 1-4 Tab    {}    {}    {}    Diff
 ↑↓ PgUp/PgDn   Enter {}   I {}
 / {}    H {}   L {}
 A / B {}   X {}   D {}
 Space {}   C {}   Z {}
 F2 {}  F3 {}  F4 / P {}
 G Git   S {}   F Git Flow   R PR/MR
 O {} / {}   T {}   F5 {}
 F6 GUI/TUI   {}    {}   F9 {}
 F10 {} / {}   F11 {}   F12 {}
 Y Cherry-pick   W GUI   Q {}   Esc {}",
                L::Projects,
                L::Graph,
                L::Changes,
                L::Open,
                L::Init,
                L::FindProject,
                L::FindHistory,
                L::FileHistory,
                L::Pair,
                L::Swap,
                L::TwoSha,
                L::Staging,
                L::Commit,
                L::Zoom,
                L::Fetch,
                L::Pull,
                L::Push,
                L::Server,
                L::Easy,
                L::Pro,
                L::Theme,
                L::Refresh,
                L::AllThemes,
                L::GitPath,
                L::Language,
                L::FileList,
                L::FileTree,
                L::StopScan,
                L::About,
                L::Leave,
                L::Reset
            ))
            .fg(t.fg),
            inner,
        );
    } else {
        let [hints, field, error] = Layout::vertical([Length(2), Length(1), Min(0)]).areas(inner);
        frame.render_widget(
            Paragraph::new(hint).wrap(Default::default()).fg(t.fg),
            hints,
        );
        let value = Line::from(format!(" › {}█", clean(&app.input)));
        let offset = value.width().saturating_sub(field.width as usize);
        frame.render_widget(
            Paragraph::new(value)
                .fg(t.key)
                .bg(t.selection)
                .scroll((0, offset as u16)),
            field,
        );
        frame.render_widget(
            Paragraph::new(diagnostic_lines(&app.notice, t))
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
        frame.render_widget(Paragraph::new(L::Minimum.get()).fg(t.key), area);
        return;
    }
    if let Some(audit) = &mut app.audit {
        audit::draw(frame, audit, &mut app.targets, t);
        return;
    }
    if let Some(editor) = &app.editor {
        conflict(frame, editor, &app.notice, t);
        return;
    }
    if app.hub.is_some() {
        hub::draw(frame, app, t);
        if app.commands.step != crate::commands::Step::Closed {
            commands(frame, app, t)
        }
        return;
    }
    let big = area.height >= 31 && area.width >= 100;
    let selected_error = (app.focus == Projects)
        .then(|| app.selected_project())
        .flatten()
        .and_then(|p| app.tree.errors.get(&p.path));
    let reason = if !app.notice.is_empty() {
        Some(&app.notice)
    } else {
        selected_error
    };
    let diagnostic = reason
        .filter(|s| s.contains(egit_core::GIT_DETAIL))
        .map(|s| diagnostic_lines(s, t));
    let [header, main, status, buttons] = Layout::vertical([
        Length(if big { 3 } else { 2 }),
        Min(0),
        Length(if diagnostic.is_some() && !app.zoom {
            3
        } else {
            1
        }),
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
    if !app.zoom {
        frame.render_widget(" F12 ".fg(t.dim), Rect::new(brand.x, brand.y + 1, 5, 1));
        app.targets.push((brand, Target::About));
    }
    let r = app.repo.as_ref();
    let path = r.map_or(&app.root, |r| &r.path);
    // Keep the repository name and a gutter before the activity chart.
    let path_width = context.width.saturating_sub(2) as usize;
    let path = tail(path, path_width);
    let label = r.map_or(L::ProjectsTitle.get(), |r| r.branch.as_str());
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
                Line::from(L::Activity.get().fg(t.dim)),
                Line::from(app.activity.as_str().fg(t.add)),
            ]),
            activity,
        );
    }
    if !app.zoom {
        let w = 13;
        let pos = Rect::new(header.right() - w, header.y + 1, w, 1);
        frame.render_widget(L::AllThemes.get().fg(t.key).bg(t.selection), pos);
        app.targets.push((pos, Target::Themes));
        if controls.width > 0 {
            let pos = Rect::new(header.right() - 29, header.y + 1, 15, 1);
            frame.render_widget(L::GitPath.get().fg(t.key).bg(t.selection), pos);
            app.targets.push((pos, Target::GitPath));
        }
    }
    if sync_visible {
        let mut x = header.right() - 63;
        for (key, label) in [(2, L::Fetch.get()), (3, L::Pull.get()), (4, L::Push.get())] {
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
            L::Init.get(),
            'i',
            false,
        );
        button(
            frame,
            &mut app.targets,
            &mut controls,
            t,
            L::Server.get(),
            's',
            false,
        );
    }
    button(
        frame,
        &mut app.targets,
        &mut controls,
        t,
        if app.pro { L::Pro.get() } else { L::Easy.get() },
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
        frame.render_widget(
            format!(" F9 {} ", crate::i18n::code().to_ascii_uppercase())
                .fg(t.key)
                .bg(t.selection)
                .bold(),
            live,
        );
        app.targets.push((live, Target::Languages));
        let notice = if !app.notice.is_empty() {
            clean(&app.notice).fg(t.warn)
        } else if let Some(scan) = &app.scan {
            app.targets.push((msg, Target::Sync(11)));
            format!(
                "F11 {}   {}: {}   {}: {}   {}: {}",
                L::StopScan,
                L::Projects,
                scan.found,
                L::Folders,
                scan.visited,
                L::Skipped,
                scan.skipped
            )
            .fg(t.key)
        } else if app.focus == Projects {
            let path = app
                .project_path()
                .and_then(|p| p.to_str())
                .unwrap_or(&app.root);
            if app.project_folder() {
                format!("{}   {}", L::GroupKeys, clean(path)).fg(t.key)
            } else {
                clean(path).fg(t.dim)
            }
        } else if app.comparison.pinned() && !app.comparison.paired() {
            let slot = if app.comparison.a.is_empty() {
                "A"
            } else {
                "B"
            };
            format!(
                "{}  {slot} / Enter   H {}   Esc {}",
                L::Second,
                L::Find,
                L::Reset.get().trim()
            )
            .fg(t.key)
        } else if !app.comparison.single.is_empty() {
            L::SingleHint.get().to_owned().fg(t.dim)
        } else {
            L::Idle.get().to_owned().fg(t.dim)
        };
        if let Some(lines) = diagnostic {
            frame.render_widget(Paragraph::new(lines).wrap(Default::default()), msg);
        } else {
            frame.render_widget(notice, msg);
        }
        frame.render_widget(Local::now().format("%H:%M:%S").to_string().fg(t.dim), clock);
        let group = app.focus == Projects && app.project_group();
        let mut keys = if group {
            vec![
                ('/', L::Find.get()),
                ('e', L::Explorer.get()),
                ('l', L::BrowseFolders.get()),
                (' ', L::SelectGroup.get()),
                ('\x1b', L::AllGroups.get()),
                ('?', L::Keys.get()),
            ]
        } else if app.comparison.paired() {
            vec![
                ('e', L::Actions.get()),
                ('h', L::History.get()),
                ('a', L::Start.get()),
                ('b', L::End.get()),
                ('x', L::Swap.get()),
                ('z', L::Zoom.get()),
                ('\x1b', L::Leave.get()),
            ]
        } else if app.focus == History || app.comparison.active() || app.comparison.pinned() {
            vec![
                ('e', L::Actions.get()),
                ('h', L::History.get()),
                ('a', L::Start.get()),
                ('b', L::End.get()),
                ('d', L::TwoSha.get()),
                ('z', L::Zoom.get()),
                ('y', "Cherry-pick"),
                ('?', L::Keys.get()),
            ]
        } else {
            vec![
                ('/', L::Find.get()),
                (' ', L::Staging.get()),
                ('c', L::Commit.get()),
                ('p', L::Send.get()),
                ('f', "Git Flow"),
                ('r', "PR / MR"),
                ('y', "Cherry-pick"),
                ('?', L::Keys.get()),
            ]
        };
        if app.focus == Projects && !group {
            keys.insert(0, ('l', L::BrowseFolders.get()));
        }
        if !app.pro && !group {
            keys.retain(|(k, _)| !matches!(k, ' ' | 'y'));
        }
        actions(frame, app, buttons, t, &keys);
    }
    if let Some(menu) = &app.tree.menu {
        app.targets.clear();
        frame
            .buffer_mut()
            .set_style(area, Style::new().fg(t.dim).bg(t.bg));
        let width = area.width.min(78);
        let lines = if menu
            .error()
            .is_some_and(|s| s.contains(egit_core::GIT_DETAIL))
        {
            3
        } else {
            1
        };
        let height = area
            .height
            .min(menu.labels.len().min(4096) as u16 + 3 + lines);
        let rect = Rect::new(
            (area.width - width) / 2,
            (area.height - height) / 2,
            width,
            height,
        );
        let dialog = Block::bordered()
            .title(format!(" {} ", menu.title))
            .fg(t.key)
            .bg(t.bg);
        let inside = dialog.inner(rect);
        frame.render_widget(Clear, rect);
        frame.render_widget(dialog, rect);
        let [path, list, status] =
            Layout::vertical([Length(lines), Min(1), Length(1)]).areas(inside);
        frame.render_widget(tail(&menu.context(), path.width as usize).fg(t.dim), path);
        let page = list.height as usize;
        let first = menu
            .cursor
            .saturating_sub(page / 2)
            .min(menu.labels.len().saturating_sub(page));
        for (i, label) in menu.labels.iter().enumerate().skip(first).take(page) {
            let row = Rect::new(list.x, list.y + (i - first) as u16, list.width, 1);
            let label = fit(&clean(label), row.width as usize);
            frame.render_widget(
                if i == menu.cursor {
                    label.fg(t.bg).bg(t.key)
                } else {
                    label.fg(t.fg)
                },
                row,
            );
            app.targets.push((row, Target::Menu(i)));
        }
        if let Some(input) = menu.editing() {
            frame.render_widget(tail(&input, status.width as usize).fg(t.key).bold(), status);
            app.targets.push((status, Target::Menu(menu.cursor)));
        } else {
            frame.render_widget(
                format!(" {}/{}   Enter   Esc", menu.cursor + 1, menu.labels.len()).fg(t.key),
                status,
            );
            app.targets.push((status, Target::Escape));
        }
        if let Some(error) = menu.error() {
            frame.render_widget(Clear, path);
            frame.render_widget(
                Paragraph::new(diagnostic_lines(error, t)).wrap(Default::default()),
                path,
            );
        }
        return;
    }
    if let Some(summary) = &mut app.summary {
        app.targets.clear();
        frame
            .buffer_mut()
            .set_style(area, Style::new().fg(t.dim).bg(t.bg));
        summary::draw(frame, summary, &mut app.targets, t);
        return;
    }
    if app.about {
        app.targets.clear();
        about::draw(frame, &mut app.targets, t);
        return;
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
    if let Some(selected) = app.language_picker {
        app.targets.clear();
        let w = area.width.min(34);
        let h = area.height.min(crate::i18n::NAMES.len() as u16 + 3);
        let rect = Rect::new((area.width - w) / 2, (area.height - h) / 2, w, h);
        frame.render_widget(Clear, rect);
        let block = Block::bordered()
            .title(format!(" F9 {} ", L::Language.get()))
            .title_bottom(" Enter   Esc ")
            .fg(t.key)
            .bg(t.bg);
        let inner = block.inner(rect);
        frame.render_widget(block, rect);
        let first = (selected + 1).saturating_sub(inner.height as usize);
        for (row, name) in crate::i18n::NAMES
            .iter()
            .copied()
            .chain([L::SystemLanguage.get()])
            .skip(first)
            .take(inner.height as usize)
            .enumerate()
        {
            let index = row + first;
            let pos = Rect::new(inner.x, inner.y + row as u16, inner.width, 1);
            let entry = match egit_core::shell::LANGUAGES.get(index) {
                Some(code) => format!("  {}   {name}", code.to_ascii_uppercase()),
                None => format!("  AUTO {name}"),
            };
            frame.render_widget(
                if selected == index {
                    entry.fg(t.bg).bg(t.key).bold()
                } else {
                    entry.fg(t.fg)
                },
                pos,
            );
            app.targets.push((pos, Target::Language(index)));
        }
    }
}

fn commands(frame: &mut Frame, app: &mut App, t: Palette) {
    app.targets.clear();
    use crate::commands::Step::*;
    let cmd = &app.commands;
    let items = cmd.items(app.pro);
    let (op, desc, labels) = items[cmd.cursor];
    let area = frame.area();
    let w = if (cmd.history.is_some() || cmd.contextual()) && cmd.step == Menu {
        area.width.min(65)
    } else if cmd.session.is_some() {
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
        if let Some(history) = &cmd.history {
            clean(&history.heading())
        } else if cmd.contextual() {
            L::Changes.to_string()
        } else if cmd.flow {
            " Git Flow ".into()
        } else if cmd.host {
            L::ServerTitle.get().to_owned()
        } else if app.pro {
            L::ProTitle.get().to_owned()
        } else {
            L::EasyTitle.get().to_owned()
        }
    } else if matches!(cmd.step, Preview | Previewing) {
        L::Preview.get().to_owned()
    } else {
        format!(" {op}  {desc} ")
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
                let mut line = if let Some(history) = &cmd.history {
                    Paragraph::new(clean(&history.label(i))).fg(if *name == "remove-tag" {
                        t.del
                    } else if *name == "tag-menu" {
                        t.warn
                    } else {
                        t.fg
                    })
                } else if cmd.contextual() {
                    Paragraph::new(format!(" {desc}")).fg(t.fg)
                } else {
                    Paragraph::new(Line::from(vec![
                        format!(" {name:13} ").fg(t.key),
                        desc.to_string().fg(t.fg),
                    ]))
                };
                if i == cmd.cursor {
                    line = line.bg(t.selection).bold();
                }
                frame.render_widget(line, row);
            }
            L::ChooseHint.get()
        }
        Form if op == "git-path" => {
            let [label, field, info] = Layout::vertical([Length(1), Length(1), Min(1)]).areas(body);
            let [title, auto] = Layout::horizontal([Min(1), Length(10)]).areas(label);
            frame.render_widget(L::Executable.get().fg(t.dim), title);
            frame.render_widget(L::Auto.get().fg(t.key).bg(t.selection), auto);
            app.targets.push((auto, Target::GitAuto));
            let path = &cmd.fields[0];
            let value = if path.is_empty() {
                L::Automatic.get().into()
            } else {
                format!(" {}█", tail(path, field.width.saturating_sub(2) as usize))
            };
            frame.render_widget(value.fg(t.key).bg(t.selection), field);
            let rows = std::iter::once(Line::from(L::InUse.get().fg(t.dim)))
                .chain(
                    cmd.context
                        .lines()
                        .map(|line| Line::from(format!(" {}", clean(line)).fg(t.fg))),
                )
                .chain([Line::from(L::Trust.get().fg(t.warn))])
                .collect::<Vec<_>>();
            frame.render_widget(Paragraph::new(rows).wrap(Default::default()), info);
            L::VerifyHint.get()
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
                if cmd.host && i == 0 && !cmd.profiles.is_empty() {
                    let profile = &cmd.profiles[cmd.provider];
                    let state = if profile.connected {
                        L::ConnectedHint
                    } else {
                        L::Disconnected
                    };
                    frame.render_widget(
                        fit(
                            &clean(&format!(" {label}  {state}  {}", profile.server_hint())),
                            body.width as usize,
                        )
                        .fg(t.dim),
                        Rect::new(body.x, y, body.width, 1),
                    );
                    let overflow = cmd
                        .profiles
                        .iter()
                        .map(|p| p.caption().len() + 2)
                        .sum::<usize>()
                        > body.width as usize;
                    let edge = if overflow { 3 } else { 0 };
                    if overflow {
                        let count = cmd.profiles.len();
                        for (x, label, index) in [
                            (body.x, " < ", (cmd.provider + count - 1) % count),
                            (body.right() - edge, " > ", (cmd.provider + 1) % count),
                        ] {
                            let arrow = Rect::new(x, y + 1, edge, 1);
                            frame.render_widget(label.fg(t.key).bold(), arrow);
                            app.targets.push((arrow, Target::Provider(index)));
                        }
                    }
                    let mut x = body.x + edge;
                    let mut first = cmd.provider;
                    let mut free = body
                        .width
                        .saturating_sub(2 * edge + (profile.caption().len() + 2) as u16);
                    while first > 0 && free >= (cmd.profiles[first - 1].caption().len() + 2) as u16
                    {
                        first -= 1;
                        free -= (cmd.profiles[first].caption().len() + 2) as u16;
                    }
                    for (n, item) in cmd.profiles.iter().enumerate().skip(first) {
                        let label = format!(" {} ", item.caption());
                        let available = body.right().saturating_sub(x + edge);
                        if n != cmd.provider && available < label.len() as u16 {
                            break;
                        }
                        let tab = Rect::new(x, y + 1, available.min(label.len() as u16), 1);
                        app.targets.push((tab, Target::Provider(n)));
                        let label = tail(&label, tab.width as usize);
                        let text = if n == cmd.provider {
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
                    Paragraph::new(L::SelfHosted.get())
                        .fg(t.dim)
                        .wrap(Default::default()),
                    Rect::new(body.x, body.y + 3, body.width, body.height - 3),
                );
            }
            if op == "default-ui" {
                L::ShellHint.get()
            } else if op == "seed" {
                L::TemplateHint.get()
            } else if matches!(op, "configure" | "new-profile") && cmd.field + 1 == labels.len() {
                L::PublicId.get()
            } else if cmd.host && cmd.field == 0 {
                L::ProviderHint.get()
            } else if cmd.field + 1 == labels.len() && cmd.submits(op) {
                L::RunHint.get()
            } else {
                L::FieldHint.get()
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
                L::LineHint.get()
            } else {
                L::PickHint.get()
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
            L::ReviewHint.get()
        }
        Confirm if op == "git-path" => {
            let prompt = if cmd.fields[0].is_empty() {
                L::AutoPrompt.get()
            } else {
                L::PathPrompt.get()
            };
            let mut rows = vec![Line::from(prompt.fg(t.key).bold())];
            rows.extend(
                cmd.output
                    .lines()
                    .map(|line| Line::from(format!(" {}", clean(line)).fg(t.fg))),
            );
            frame.render_widget(Paragraph::new(rows).wrap(Default::default()), body);
            L::SaveHint.get()
        }
        Confirm => {
            let mut rows = Vec::new();
            if cmd.warning {
                rows.push(Line::from(L::ConflictPrompt.get()).fg(t.warn).bold());
            }
            rows.push(Line::from(clean(&cmd.context).fg(t.key).bold()));
            for (i, label) in labels.iter().enumerate() {
                if i == 0
                    && cmd.host
                    && cmd.context.contains("://")
                    && !cmd.fields[0].contains(':')
                    && !matches!(op, "login" | "configure" | "new-profile")
                {
                    continue;
                }
                rows.push(Line::from(format!(" {label}: {}", clean(&cmd.fields[i]))));
            }
            if let Some(session) = &cmd.session {
                rows.push(Line::from(clean(&session.describe()).fg(t.key)));
                if cmd.host {
                    rows.push(
                        Line::from(format!("{}: {}", L::Publish, clean(&session.draft))).fg(t.warn),
                    );
                } else {
                    rows.push(Line::from(L::RewritePrompt.get()).fg(t.warn));
                }
            }
            let para = Paragraph::new(rows).fg(t.fg).wrap(Default::default());
            frame.render_widget(para, body);
            L::ConfirmHint.get()
        }
        Busy if op == "login" => {
            let message = if cmd.cancelling {
                L::Cancelling.get().into()
            } else if cmd.output.is_empty() {
                L::AwaitLogin.get().into()
            } else {
                format!("{1}\n\n{0}", L::BrowserCheck, clean(&cmd.output))
            };
            frame.render_widget(
                Paragraph::new(message)
                    .fg(t.key)
                    .bold()
                    .wrap(Default::default()),
                body,
            );
            L::Browser.get()
        }
        Previewing => {
            frame.render_widget(L::CheckingMerge.get().fg(t.key), body);
            L::Wait.get()
        }
        GitInfo | GitCheck => {
            frame.render_widget(L::CheckingGit.get().fg(t.key), body);
            L::Wait.get()
        }
        Busy => {
            frame.render_widget(L::Busy.get().fg(t.key), body);
            L::Wait.get()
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
            L::Lines.get()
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
                L::RiskHint.get()
            } else if cmd.step == Preview {
                L::RunHint.get()
            } else {
                L::Scroll.get()
            }
        }
        Closed => return,
    };
    frame.render_widget(
        Paragraph::new(diagnostic_lines(&app.notice, t))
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
                L::CancelButton.get()
            } else {
                L::Back.get()
            },
            '\x1b',
            false,
        );
        if matches!(
            cmd.step,
            Form | Preview | Confirm | Result | Comment | Choose
        ) {
            let label = match cmd.step {
                Form if op == "git-path" => L::Check.get(),
                Confirm if op == "git-path" => L::Save.get(),
                Preview if cmd.warning => L::Risk.get(),
                Form if cmd.field + 1 == labels.len() && cmd.submits(op) => L::RunNow.get(),
                Comment => L::Publish.get(),
                Preview => L::RunNow.get(),
                Form | Choose => L::Next.get(),
                Confirm => L::Confirm.get(),
                _ => L::Commands.get(),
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
        format!(
            " EGit  {}: {}",
            L::Conflict.get().trim(),
            clean(&editor.file)
        )
        .fg(t.key),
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
            .title([L::Base.get(), L::Ours.get(), L::Theirs.get()][i].fg(t.fg));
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
        "{} {}:{} ",
        L::Result,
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
        Some(true) => L::SaveResult.get(),
        Some(false) => L::Discard.get(),
        None => L::EditorHelp.get(),
    };
    if notice.contains(egit_core::GIT_DETAIL) {
        frame.render_widget(
            Paragraph::new(diagnostic_lines(notice, t)).wrap(Default::default()),
            hint,
        );
        return;
    }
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
