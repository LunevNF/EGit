use super::{clean, local_branch, rebasing, run, validate_name};
use crate::git::rebase_sequence;
use serde::{Deserialize, Serialize};
use std::{collections::HashSet, io::Write};
use tempfile::NamedTempFile;

pub(super) fn amend(path: &str, message: &str) -> Result<String, String> {
    let gitdir = run(path, &["rev-parse", "--absolute-git-dir"])?;
    let marker = std::path::Path::new(gitdir.trim_end()).join("rebase-merge/amend");
    let expected =
        std::fs::read_to_string(marker).map_err(|_| "Нет остановки rebase на команде edit")?;
    let head = run(path, &["rev-parse", "HEAD"])?;
    if expected.trim_end() != head.trim_end() {
        return Err("Коммит уже изменён. Проверьте историю перед продолжением".into());
    }
    if message.trim().is_empty() {
        run(path, &["commit", "--amend", "--no-edit"])
    } else {
        run(path, &["commit", "--amend", "-m", message])
    }
}

#[derive(Serialize, Deserialize)]
struct Plan {
    branch: String,
    head: String,
    base: String,
    onto: String,
    steps: Vec<Step>,
}

#[derive(Serialize, Deserialize)]
struct Step {
    sha: String,
    title: String,
    action: String,
}

fn plan(path: &str, base: &str) -> Result<Plan, String> {
    if rebasing(path)? {
        return Err("Сначала завершите текущий rebase".into());
    }
    clean(path)?;
    validate_name(path, base, "heads")?;
    let target = local_branch(path, base)?;
    let current = run(path, &["symbolic-ref", "HEAD"])?;
    let branch = current
        .trim_end()
        .strip_prefix("refs/heads/")
        .ok_or("Нужна локальная ветка")?;
    if base == branch {
        return Err("Выберите другую базовую ветку".into());
    }
    let head = run(path, &["rev-parse", "--verify", "HEAD"])?
        .trim_end()
        .to_owned();
    let onto = run(path, &["rev-parse", "--verify", &target])?
        .trim_end()
        .to_owned();
    run(path, &["merge-base", &head, &onto]).map_err(|_| "У веток нет общей базы")?;
    let range = format!("{onto}..{head}");
    // NUL keeps commit titles separate even when they contain tabs.
    let rows = run(
        path,
        &[
            "log",
            "--reverse",
            "--format=%H%x00%P%x00%s",
            "-z",
            &range,
            "--",
        ],
    )?;
    let mut fields = rows.split_terminator('\0');
    let mut steps = Vec::new();
    while let Some(sha) = fields.next() {
        let parents = fields.next().ok_or("Отсутствуют родители")?;
        if parents.split_ascii_whitespace().count() != 1 {
            return Err("В диапазоне есть слияние. Выберите перенос с сохранением слияний".into());
        }
        let title = fields.next().ok_or("Нет заголовка")?;
        steps.push(Step {
            sha: sha.into(),
            title: title.into(),
            action: "pick".into(),
        });
    }
    if steps.is_empty() {
        return Err("Нет коммитов для переноса".into());
    }
    Ok(Plan {
        branch: branch.into(),
        head,
        base: base.into(),
        onto,
        steps,
    })
}

pub(super) fn preview(path: &str, base: &str) -> Result<String, String> {
    serde_json::to_string(&plan(path, base)?).map_err(|e| e.to_string())
}

pub(super) fn apply(path: &str, value: &str) -> Result<String, String> {
    let desired: Plan = serde_json::from_str(value).map_err(|_| "Неверный план rebase")?;
    let current = plan(path, &desired.base)?;
    if current.head != desired.head
        || current.branch != desired.branch
        || current.onto != desired.onto
    {
        return Err("Ветка или база изменилась. Составьте план заново".into());
    }
    let mut expected: HashSet<_> = current.steps.iter().map(|s| s.sha.as_str()).collect();
    let mut todo = NamedTempFile::new().map_err(|e| e.to_string())?;
    let mut kept = false;
    let mut edit = false;
    for step in &desired.steps {
        if !expected.remove(step.sha.as_str()) {
            return Err("В плане есть лишний или повторный коммит".into());
        }
        match step.action.as_str() {
            "pick" | "edit" => {
                kept = true;
                edit |= step.action == "edit";
            }
            "drop" => (),
            "squash" | "fixup" if kept => (),
            "squash" | "fixup" => return Err("Нет предыдущего коммита для объединения".into()),
            _ => return Err("Неизвестная команда rebase".into()),
        }
        // Never feed user-supplied commit titles or raw todo commands to Git.
        writeln!(todo, "{} {}", step.action, step.sha).map_err(|e| e.to_string())?;
    }
    if !expected.is_empty() || !kept {
        return Err("Каждый коммит нужен в плане. Оставьте хотя бы один pick или edit".into());
    }
    let branch = format!("refs/heads/{}", current.branch);
    super::check_incoming(path, &current.onto)?;
    rebase_sequence(
        path,
        &[
            "rebase",
            "--interactive",
            "--no-autostash",
            "--no-update-refs",
            "--no-autosquash",
            "--no-rebase-merges",
            "--reapply-cherry-picks",
            "--empty=keep",
            &current.onto,
        ],
        todo.path(),
        &branch,
        &current.head,
    )?;
    if edit && rebasing(path)? {
        Ok("Пауза edit. Измените коммит и продолжите rebase".into())
    } else {
        Ok(format!(
            "Ветка {} перенесена на {}",
            current.branch, current.base
        ))
    }
}
