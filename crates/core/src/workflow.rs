use crate::git::{check_file, repo, run};
use serde::Deserialize;
use serde_json::json;
use std::{
    fs::{self, OpenOptions},
    io::Write,
    path::Path,
};

pub fn seed(path: &str, ignore: &str) -> Result<String, String> {
    repo(path)?;
    let dir = Path::new(path);
    if !dir.join(".git").exists() {
        return Err("Нет рабочей копии".into());
    }
    let extra = match ignore {
        "Базовый" => "",
        "Node.js" => "node_modules/\ndist/\n",
        "Python" => "__pycache__/\n.venv/\n*.pyc\n",
        ".NET" => "bin/\nobj/\n.vs/\n",
        "Rust" => "/target/\n",
        _ => return Err("Неизвестный шаблон".into()),
    };
    let name = dir.file_name().unwrap_or_default().to_string_lossy();
    let mut created = Vec::new();
    for (file, text) in [
        (
            ".gitignore",
            format!(".env\n.env.*\n!.env.example\n.DS_Store\nThumbs.db\n{extra}"),
        ),
        ("README.md", format!("# {name}\n")),
    ] {
        match OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(dir.join(file))
        {
            Ok(mut fd) => {
                fd.write_all(text.as_bytes()).map_err(|e| e.to_string())?;
                created.push(file);
            }
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => (),
            Err(e) => return Err(e.to_string()),
        }
    }
    Ok(created.join("\n"))
}
fn unresolved(path: &str) -> Result<Vec<String>, String> {
    let raw = run(
        path,
        &["diff", "--name-only", "--diff-filter=U", "-z", "--"],
    )?;
    Ok(raw.split_terminator('\0').map(String::from).collect())
}
fn snapshot(path: &str, file: &str) -> Result<String, String> {
    check_file(file)?;
    if !unresolved(path)?.iter().any(|f| f == file) {
        return Err("Конфликт уже разрешён или файл не найден".into());
    }
    let mut p = Path::new(path).to_owned();
    for part in Path::new(file).components() {
        p.push(part);
        let meta = p.symlink_metadata().map_err(|e| e.to_string())?;
        if crate::catalog::linked(&meta) {
            return Err("Ссылки требуют ручной обработки".into());
        }
    }
    let meta = p.metadata().map_err(|e| e.to_string())?;
    if !meta.is_file() || meta.len() > 2 * 1024 * 1024 {
        return Err("Редактор поддерживает обычные файлы до 2 МиБ".into());
    }
    let text = fs::read_to_string(p).map_err(|e| e.to_string())?;
    if text.contains('\0') {
        return Err("Двоичный файл".into());
    }
    Ok(text)
}
#[derive(Deserialize)]
struct Resolution {
    file: String,
    original: String,
    result: String,
}

fn marker_size(path: &str, file: &str) -> Result<usize, String> {
    let attr = run(
        path,
        &["check-attr", "-z", "conflict-marker-size", "--", file],
    )?;
    Ok(attr
        .split_terminator('\0')
        .nth(2)
        .and_then(|v| v.parse::<usize>().ok())
        .filter(|&n| n > 0)
        .unwrap_or(7))
}

fn contains_markers(path: &str, file: &str, text: &str) -> Result<bool, String> {
    let width = marker_size(path, file)?;
    // Include the base section from diff3/zdiff3, even if the other markers
    // were removed. Keep recognizing standard markers after attribute changes.
    Ok(text.lines().any(|line| {
        let Some(marker @ (b'<' | b'>' | b'|' | b'=')) = line.bytes().next() else {
            return false;
        };
        let n = line.bytes().take_while(|&b| b == marker).count();
        let suffix = &line[n..];
        (n == 7 || n == width)
            && (suffix.trim().is_empty() || (marker != b'=' && suffix.starts_with(' ')))
    }))
}

// Also protect the direct stage command used by the CLI and shell shortcuts.
pub(crate) fn check_resolution(path: &str, file: &str) -> Result<(), String> {
    // A user can resolve modify/delete outside EGit by removing the file.
    if matches!(Path::new(path).join(file).symlink_metadata(), Err(e) if e.kind() == std::io::ErrorKind::NotFound)
    {
        return Ok(());
    }
    let text = snapshot(path, file)?;
    if contains_markers(path, file, &text)? {
        return Err("В файле остались маркеры конфликта".into());
    }
    Ok(())
}

pub fn conflict(path: &str, op: &str, value: &str) -> Result<String, String> {
    if op == "conflicts" {
        return Ok(unresolved(path)?.join("\n"));
    }
    if op == "conflict" {
        let result = snapshot(path, value)?;
        let versions = run(path, &["ls-files", "-u", "-z", "--", value])?;
        let read = |stage: &str| -> Result<String, String> {
            for row in versions.split_terminator('\0') {
                if let Some((meta, f)) = row.split_once('\t') {
                    let parts = meta.split_whitespace().collect::<Vec<_>>();
                    if f == value && parts.len() == 3 && parts[2] == stage {
                        let text = run(path, &["cat-file", "blob", parts[1]])?;
                        if text.contains('\0')
                            || text.len() > 2 * 1024 * 1024
                            || !parts[0].starts_with("100")
                        {
                            return Err("Нужен небольшой текстовый файл UTF-8".into());
                        }
                        return Ok(text);
                    }
                }
            }
            if stage != "1" {
                return Err("Одна сторона удалила файл. Сохраните нужную версию или удалите файл вручную, затем добавьте решение в индекс.".into());
            }
            Ok(String::new())
        };
        return Ok(
            json!({"base":read("1")?,"ours":read("2")?,"theirs":read("3")?,"result":result,
                   "markerSize":marker_size(path,value)?})
            .to_string(),
        );
    }
    let Resolution {
        file,
        original,
        result,
    } = serde_json::from_str(value).map_err(|_| "Неверный формат разрешения конфликта")?;
    if snapshot(path, &file)? != original {
        return Err("Файл изменился. Откройте конфликт заново.".into());
    }
    if result.len() > 2 * 1024 * 1024 {
        return Err("Размер результата превышает 2 МиБ".into());
    }
    if result.contains('\0') || contains_markers(path, &file, &result)? {
        return Err("В файле остались маркеры конфликта".into());
    }
    let target = Path::new(path).join(&file);
    let mut tmp = tempfile::NamedTempFile::new_in(target.parent().ok_or("Недоступная папка")?)
        .map_err(|e| e.to_string())?;
    tmp.write_all(result.as_bytes())
        .map_err(|e| e.to_string())?;
    let perm = target.metadata().map_err(|e| e.to_string())?.permissions();
    tmp.as_file()
        .set_permissions(perm)
        .map_err(|e| e.to_string())?;
    if snapshot(path, &file)? != original {
        return Err("Файл изменился".into());
    }
    tmp.persist(target).map_err(|e| e.to_string())?;
    crate::stage(path, &file, true)
        .map_err(|e| format!("Результат сохранён, индекс не обновлён. {e}"))?;
    Ok("Результат сохранён в индексе".into())
}
