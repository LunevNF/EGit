use super::*;
use crate::audit::Audit;
use ratatui::widgets::Wrap;

pub(super) fn draw(
    frame: &mut Frame,
    task: &mut Audit,
    targets: &mut Vec<(Rect, Target)>,
    t: Palette,
) {
    let area = frame.area();
    let border = Block::bordered()
        .border_style(t.line)
        .title(format!(" {} ", L::Audit).fg(t.key).bold());
    let inner = border.inner(area);
    frame.render_widget(border, area);
    let narrow = inner.width < 45;
    let ready = !task.busy() && task.error.is_none();
    let [path, body, status, mut actions] = Layout::vertical([
        Length(1),
        Min(1),
        Length(u16::from(ready)),
        Length(if narrow && ready { 2 } else { 1 }),
    ])
    .areas(inner);
    frame.render_widget(tail(&task.path, path.width.into()).fg(t.dim), path);
    let mut counter = None;
    if task.busy() {
        let message = format!("{}  {}: {}", L::Scanning, L::Folders, task.scanned());
        frame.render_widget(
            Paragraph::new(message).fg(t.key).wrap(Wrap { trim: true }),
            body,
        );
    } else if let Some(error) = &task.error {
        frame.render_widget(
            Paragraph::new(diagnostic_lines(error, t)).wrap(Wrap { trim: true }),
            body,
        );
    } else {
        task.reflow(body.width.into(), body.height.into());
        for (i, row) in task
            .rows
            .iter()
            .skip(task.offset)
            .take(task.page)
            .enumerate()
        {
            let area = Rect::new(body.x, body.y + i as u16, body.width, 1);
            let index = task.offset + i;
            let mut content = Line::default();
            if row.level > 0 {
                targets.push((area, Target::SelectLine(index)));
                if row.level == 3 {
                    content.push_span("  ");
                }
                let arrow = if !row.first {
                    "  "
                } else if task.closed(row.line) {
                    "▸ "
                } else {
                    "▾ "
                };
                content.push_span(arrow.fg(t.key));
            }
            let text = row.text.as_str();
            content.push_span(match row.level {
                2 => text.fg(t.key).bold(),
                3 if text.starts_with('[') => text.fg(t.warn).bold(),
                3 => text.fg(t.alt).bold(),
                _ => text.fg(t.fg),
            });
            if index == task.cursor {
                frame.render_widget(Block::default().bg(t.selection), area);
            }
            frame.render_widget(content, area);
        }
        let total = task.rows.len();
        let last = (task.offset + task.page).min(total);
        let keys = if narrow {
            "  Tab  Enter"
        } else if inner.width < 72 {
            "    Tab  Enter  PgUp  PgDn"
        } else {
            L::AuditKeys.get()
        };
        counter = Some(format!(
            "{}–{last} / {total}{keys}",
            (task.offset + 1).min(total)
        ));
        button(
            frame,
            targets,
            &mut actions,
            t,
            L::AuditCopy.get(),
            'c',
            true,
        );
        let expand = format!("+ {}", L::UnfoldAll);
        let collapse = format!("- {}", L::FoldAll);
        let tools = Span::raw(&expand).width()
            + Span::raw(&collapse).width()
            + Span::raw(L::AuditBack.get()).width()
            + 2;
        if tools <= actions.width as usize {
            button(frame, targets, &mut actions, t, &expand, '+', false);
            button(frame, targets, &mut actions, t, &collapse, '-', false);
        }
        if narrow {
            actions = Rect::new(inner.x, actions.y + 1, inner.width, 1);
        }
    }
    let close = if task.busy() { L::Cancel } else { L::AuditBack };
    button(frame, targets, &mut actions, t, close.get(), '\x1b', false);
    if let Some(message) = task.feedback.as_ref().or(counter.as_ref()) {
        frame.render_widget(message.as_str().fg(t.dim), status);
    }
}
