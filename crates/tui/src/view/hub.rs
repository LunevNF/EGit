use super::*;
use crate::hub::{finishable, Page::*, PAGES};
use ratatui::widgets::Wrap;

fn panel_box(frame: &mut Frame, area: Rect, t: Palette, label: &str) -> Rect {
    let block = Block::bordered()
        .border_style(t.line)
        .title(format!(" {label} ").fg(t.key).bold());
    let inner = block.inner(area);
    frame.render_widget(block, area);
    inner
}
fn note(frame: &mut Frame, area: Rect, t: Palette, title: &str, text: &str, offset: u16) {
    let inside = panel_box(frame, area, t, title);
    let lines = text.lines().map(clean).collect::<Vec<_>>().join("\n");
    let paragraph = Paragraph::new(lines).fg(t.fg).wrap(Wrap { trim: false });
    frame.render_widget(paragraph.scroll((offset, 0)), inside);
}

pub(super) fn draw(frame: &mut Frame, app: &mut App, t: Palette) {
    let (Some(h), Some(repo)) = (&app.hub, &app.repo) else {
        return;
    };
    let area = frame.area();
    let compact = area.width < 75;
    let reason = if app.notice.is_empty() {
        &h.data.error
    } else {
        &app.notice
    };
    let diagnostic = !h.editing && reason.contains(egit_core::GIT_DETAIL);
    let [header, mut nav, mut tools, main, status, mut footer] = Layout::vertical([
        Length(1),
        Length(1),
        Length(1),
        Min(0),
        Length(if diagnostic { 3 } else { 1 }),
        Length(1),
    ])
    .areas(area);
    let page = h.page;
    let project = if h.data.project.is_empty() {
        &repo.path
    } else {
        &h.data.project
    };
    frame.render_widget(
        Line::from(vec![
            " EGit  ".fg(t.key).bold(),
            tail(project, header.width.saturating_sub(30) as usize).fg(t.fg),
            format!("  {}  ", clean(&repo.branch)).fg(t.add),
            h.data.provider.as_str().fg(t.dim),
        ]),
        header,
    );
    let tabs = [
        L::Server.get().trim(),
        "PR/MR",
        L::Releases.get(),
        "Git Flow",
        L::HubAccounts.get(),
    ];
    for (i, key) in ['1', '2', '3', '4', 'a'].into_iter().enumerate() {
        let label = if compact && page != PAGES[i] {
            format!(" {} ", key.to_ascii_uppercase())
        } else {
            format!(" {} {} ", key.to_ascii_uppercase(), tabs[i])
        };
        button(
            frame,
            &mut app.targets,
            &mut nav,
            t,
            &label,
            key,
            page == PAGES[i],
        );
    }
    let mut actions = vec![];
    match page {
        Server => {
            actions.extend([
                ('f', L::Fetch),
                ('l', L::Pull),
                ('p', L::Push),
                ('e', L::HubAuthor),
            ]);
            if !app.origin {
                actions.push(('c', L::Connect))
            }
        }
        Reviews => {
            actions.extend([('n', L::Create), ('d', L::Review)]);
        }
        Releases => actions.extend([('n', L::PublishRelease), ('t', L::PushTag)]),
        Flow => {
            actions.push(('n', L::Create));
            if finishable(&repo.branch) {
                actions.push(('x', L::FlowFinish))
            }
            actions.push(('b', L::HubBuilds))
        }
        Accounts => actions.extend([
            ('n', L::AddProfile),
            ('b', L::HubLink),
            ('w', L::Whoami),
            ('x', L::Logout),
            ('c', L::Configure),
        ]),
    }
    for (key, label) in actions {
        let full = format!(" {} {} ", key.to_ascii_uppercase(), label.get().trim());
        let short = format!(" {} ", key.to_ascii_uppercase());
        let label = if Span::raw(&full).width() > tools.width as usize {
            &short
        } else {
            &full
        };
        button(frame, &mut app.targets, &mut tools, t, label, key, false);
    }
    button(
        frame,
        &mut app.targets,
        &mut footer,
        t,
        L::Back.get(),
        '\x1b',
        false,
    );
    button(
        frame,
        &mut app.targets,
        &mut footer,
        t,
        L::HubMenu.get(),
        'm',
        false,
    );
    if page != Flow {
        button(
            frame,
            &mut app.targets,
            &mut footer,
            t,
            &format!(" / {} ", L::Find),
            '/',
            false,
        );
    }
    if matches!(page, Reviews | Releases) {
        if h.number > 1 {
            button(frame, &mut app.targets, &mut footer, t, " [ ", '[', false)
        }
        if h.data.rows.len() >= 30 {
            button(frame, &mut app.targets, &mut footer, t, " ] ", ']', false)
        }
    }
    frame.render_widget(" J/K  Enter  PgUp/PgDn  F5".fg(t.dim), footer);
    let message = if h.editing {
        format!(" / {}█", h.query)
    } else if !app.notice.is_empty() {
        clean(&app.notice)
    } else if h.loading() {
        L::Busy.get().to_string()
    } else if !h.data.error.is_empty() {
        clean(&h.data.error)
    } else if !h.query.is_empty() {
        format!(" / {}", h.query)
    } else {
        String::new()
    };
    frame.render_widget(
        message.fg(if app.notice.is_empty() && h.data.error.is_empty() {
            t.key
        } else {
            t.warn
        }),
        status,
    );
    if diagnostic {
        frame.render_widget(Clear, status);
        frame.render_widget(
            Paragraph::new(diagnostic_lines(reason, t)).wrap(Default::default()),
            status,
        );
    }
    let [left, right] = if area.width >= 90 {
        Layout::horizontal([Percentage(61), Min(0)])
            .spacing(1)
            .areas(main)
    } else if main.height >= 12 {
        Layout::vertical([Percentage(56), Min(0)]).areas(main)
    } else {
        [main, Rect::default()]
    };
    let label = match page {
        Server => L::HubSync.get(),
        Reviews => "PR / MR",
        Releases => L::Releases.get(),
        Flow => L::HubStart.get(),
        Accounts => L::HubAccounts.get(),
    };
    let mut list = panel_box(frame, left, t, label);
    if page == Server {
        let [context, body] = Layout::vertical([Length(1), Min(0)]).areas(list);
        list = body;
        let refs = repo
            .upstream
            .as_ref()
            .map(|up| format!("{} -> {}", clean(&repo.branch), clean(up)))
            .unwrap_or_else(|| clean(&repo.branch));
        let changes = if repo.files.is_empty() {
            L::NoChanges.get().into()
        } else {
            format!("{}: {}", L::Changes, repo.files.len())
        };
        frame.render_widget(
            Line::from(vec![
                refs.fg(t.key),
                format!("  {changes}").fg(if repo.files.is_empty() { t.add } else { t.warn }),
            ]),
            context,
        );
    }
    if matches!(page, Server | Reviews) {
        let [mut filters, body] = Layout::vertical([Length(1), Min(0)]).areas(list);
        list = body;
        let names = if page == Server {
            vec![
                ('h', L::History.get().to_string()),
                ('i', format!("{} {}", L::HubIncoming, repo.behind)),
                ('o', format!("{} {}", L::HubOutgoing, repo.ahead)),
            ]
        } else {
            let mut labels = vec![
                ('v', L::HubOpen.get().to_string()),
                ('t', L::HubClosed.get().to_string()),
            ];
            if h.data.provider.starts_with("gitlab") {
                labels.push(('z', L::HubMerged.get().to_string()))
            }
            labels
        };
        for (i, (key, name)) in names.iter().enumerate() {
            button(
                frame,
                &mut app.targets,
                &mut filters,
                t,
                &format!(" {name} "),
                *key,
                h.filter == i,
            )
        }
    }
    let rows = h.rows();
    let count = if page == Flow { 3 } else { rows.len() };
    let start = (h.cursor + 1).saturating_sub(list.height as usize);
    if count == 0 && !h.loading() {
        frame.render_widget(L::Empty.get().fg(t.dim), list)
    }
    for (i, area) in (start..count).zip(list.rows()) {
        let active = i == h.cursor;
        let marker = if active { " > " } else { "   " };
        let w = area.width.saturating_sub(4) as usize;
        let mut spans = vec![marker.fg(t.key)];
        if page == Flow {
            let (action, route) = [
                (L::FlowFeature, "develop -> feature/*"),
                (L::FlowRelease, "develop -> release/*"),
                (L::FlowFix, "main -> hotfix/*"),
            ][i];
            let width = w.saturating_sub(route.len() + 1);
            spans.push(fit(action.get(), width).fg(t.fg));
            spans.push(format!(" {route}").fg(t.key));
        } else {
            let r = rows[i];
            let id = match page {
                Reviews => format!(
                    "{}{}",
                    if h.data.provider.starts_with("gitlab") {
                        "!"
                    } else {
                        "#"
                    },
                    r.id
                ),
                Accounts => {
                    if r.id == h.data.provider {
                        "[x]".into()
                    } else {
                        "[ ]".into()
                    }
                }
                _ => clean(&r.id),
            };
            let id = fit(&id, (w / 3).clamp(4, 16));
            let rem = w.saturating_sub(Span::raw(&id).width() + 1);
            let meta = match page {
                Server if rem > 36 => format!("{} {}", fit(&r.info, 10), r.body),
                Accounts if rem > 28 => fit(&r.body, rem / 2),
                _ => String::new(),
            };
            spans.push(format!("{id} ").fg(t.key));
            spans.push(fit(&r.title, rem.saturating_sub(Span::raw(&meta).width())).fg(t.fg));
            spans.push(meta.fg(t.dim));
        }
        let bg = if active { t.selection } else { t.bg };
        frame.render_widget(Paragraph::new(Line::from(spans)).bg(bg), area);
        app.targets.push((area, Target::Menu(i)));
    }
    if right.is_empty() {
        return;
    }
    match page {
        Server => {
            let [connection, author, recent] = Layout::vertical([
                Min(4),
                Length(4),
                Length(if right.height >= 14 { 6 } else { 0 }),
            ])
            .areas(right);
            let text = format!("origin  {}", h.data.origin);
            note(frame, connection, t, L::HubConnect.get(), &text, 0);
            note(frame, author, t, L::HubAuthor.get(), &h.data.author, 0);
            note(frame, recent, t, L::HubRecent.get(), &h.log.join("\n"), 0);
        }
        Flow => {
            let [branch, builds] = Layout::vertical([Length(5), Min(0)]).areas(right);
            note(frame, branch, t, L::HubBranch.get(), &repo.branch, 0);
            let title = if h.data.provider.starts_with("gitlab") {
                "GitLab CI/CD"
            } else {
                "Actions"
            };
            note(
                frame,
                builds,
                t,
                title,
                &format!("{}\nB  {}", h.data.project, L::HubBuilds),
                0,
            )
        }
        Accounts => {
            if let Some(row) = rows.get(h.cursor) {
                let content = format!("{}\n{}", row.info, row.body);
                note(frame, right, t, L::HubAccounts.get(), &content, h.offset)
            }
        }
        _ => {
            if let Some(row) = rows.get(h.cursor) {
                let content = format!("{}\n{}\n\n{}", row.title, row.info, row.body);
                note(frame, right, t, &clean(&row.id), &content, h.offset)
            }
        }
    }
}
