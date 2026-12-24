use super::{rgb, Block, Clear, Frame, Line, Palette, Rect, Stylize, Target, L};

const ADDRESS: &str = "0x589eD486Ba5C290240e60fb3ccaefAFbf2aE0c31";
const QR: &str = include_str!("../donation.txt");
const QR_WIDTH: u16 = 37;
const QR_HEIGHT: u16 = QR_WIDTH.div_ceil(2);

fn qr(frame: &mut Frame, x: u16, y: u16) {
    // Two square modules per cell. Preserve the white quiet zone in every theme.
    let rows: Vec<_> = QR.lines().map(str::as_bytes).collect();
    for (row, pair) in rows.chunks(2).enumerate() {
        let line: String = pair[0]
            .iter()
            .enumerate()
            .map(|(i, top)| {
                match (
                    *top == b'1',
                    pair.get(1).is_some_and(|bottom| bottom[i] == b'1'),
                ) {
                    (true, true) => '█',
                    (true, false) => '▀',
                    (false, true) => '▄',
                    _ => ' ',
                }
            })
            .collect();
        frame.render_widget(
            line.fg(rgb(0)).bg(rgb(0xffffff)),
            Rect::new(x, y + row as u16, QR_WIDTH, 1),
        );
    }
}

pub(super) fn draw(frame: &mut Frame, targets: &mut Vec<(Rect, Target)>, t: Palette) {
    let area = frame.area();
    let side = area.width >= 70 && area.height >= 23;
    let stacked = !side && area.width >= QR_WIDTH + 2 && area.height >= 31;
    let w = area.width.min(if side { 88 } else { 54 });
    let h = area.height.min(if side {
        23
    } else if stacked {
        35
    } else {
        16
    });
    let rect = Rect::new((area.width - w) / 2, (area.height - h) / 2, w, h);
    let back = if w >= 32 { L::Back.get() } else { " Esc " };
    let block = Block::bordered()
        .title(format!(" F12 {} ", L::About))
        .title_bottom(Line::from(" Enter Telegram ").left_aligned())
        .title_bottom(Line::from(back).right_aligned())
        .fg(t.key)
        .bg(t.bg);
    let inner = block.inner(rect);
    frame.render_widget(Clear, rect);
    frame.render_widget(block, rect);
    targets.push((Rect::new(inner.x, inner.bottom(), 16, 1), Target::Telegram));
    let back_width = Line::from(back).width() as u16;
    targets.push((
        Rect::new(inner.right() - back_width, inner.bottom(), back_width, 1),
        Target::Escape,
    ));

    let mut text = inner;
    if side {
        text.width -= QR_WIDTH + 2;
        text.height = QR_HEIGHT;
        qr(frame, text.right() + 1, inner.y);
    } else if stacked {
        text.height -= QR_HEIGHT;
        qr(frame, inner.x + (inner.width - QR_WIDTH) / 2, text.bottom());
    }
    let split = inner.width < ADDRESS.len() as u16;
    let address_rows = if split { 2 } else { 1 };
    let address_y = if side {
        inner.bottom() - 1
    } else {
        text.bottom() - address_rows
    };
    if !side {
        text.height -= address_rows;
    }
    let labels = text.height >= 6 && text.width >= 26;
    let mut support = Vec::<String>::new();
    if labels {
        let mut line = String::from("♥");
        for word in L::SupportAuthor.get().split_whitespace() {
            let next = format!("{line} {word}");
            if Line::from(next.as_str()).width() <= usize::from(text.width) {
                line = next;
            } else {
                support.push(line);
                line = word.to_owned();
            }
        }
        support.push(line);
        if 5 + support.len() > usize::from(text.height) {
            support = vec![L::Donate.get().to_owned()];
        }
    }
    let used = if labels { 5 + support.len() as u16 } else { 4 };
    let origin = L::OriginNote.get();
    let show_origin =
        labels && used < text.height && Line::from(origin).width() <= usize::from(text.width);
    let gap = text.height.saturating_sub(used + u16::from(show_origin)) / 4;
    let mut y = text.y + gap;
    let mut row = |line: Line, space: u16| {
        y += space;
        let pos = Rect::new(text.x, y, text.width, 1);
        frame.render_widget(line.centered(), pos);
        y += 1;
        pos
    };
    let version = egit_core::APP_VERSION;
    let heading = if labels {
        format!("EGit   {} {version}", L::Version)
    } else {
        format!("EGit v{version}")
    };
    row(Line::from(heading).fg(t.key).bold(), 0);

    if labels {
        row(Line::from(L::Creator.get()).fg(t.dim), gap);
    }
    row(
        Line::from("LunevNF").fg(t.fg).bold(),
        if labels { 0 } else { gap },
    );

    if show_origin {
        row(Line::from(origin).fg(t.dim), 0);
    }
    let url = "https://t.me/LNF777";
    let mut link = row(Line::from(url).fg(t.key).underlined(), gap);
    link.x += (link.width - url.len() as u16) / 2;
    link.width = url.len() as u16;
    targets.push((link, Target::Telegram));

    for (i, line) in support.into_iter().enumerate() {
        row(Line::from(line).fg(t.key), if i == 0 { gap } else { 0 });
    }
    row(
        Line::from("USDT Ethereum ERC-20").fg(t.fg).bold(),
        if labels { 0 } else { gap },
    );
    let parts = if split {
        [&ADDRESS[..21], &ADDRESS[21..]]
    } else {
        [ADDRESS, ""]
    };
    for (i, part) in parts.iter().take(address_rows as usize).enumerate() {
        frame.render_widget(
            Line::from(*part).fg(t.add).centered(),
            Rect::new(inner.x, address_y + i as u16, inner.width, 1),
        );
    }
}
