use super::Request;
use serde::Deserialize;
use serde_json::{json, Value};

const STALE: &str = "Изменения обновились. Откройте ревью заново и проверьте строку.";
const WAIT: &str = "Нет актуальной версии патча. Повторите после обновления запроса.";

#[derive(PartialEq)]
pub(super) struct Refs {
    head: String,
    base: String,
    start: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Comment {
    path: String,
    side: String,
    line: u32,
    body: String,
    old_path: Option<String>,
    old_line: Option<u32>,
    expected_base: Option<String>,
    expected_start: Option<String>,
}

fn valid_path(path: &str) -> bool {
    !path.chars().any(char::is_control) && path.split('/').all(|s| !matches!(s, "" | "." | ".."))
}

impl Refs {
    pub(super) fn parse(provider: &str, data: &Value) -> Result<Self, String> {
        let sha = |key| {
            data.pointer(key)
                .and_then(Value::as_str)
                .filter(|s| matches!(s.len(), 40 | 64) && s.bytes().all(|c| c.is_ascii_hexdigit()))
                .map(str::to_owned)
                .ok_or(WAIT)
        };
        if provider == "gitlab" {
            let head = sha("/diff_refs/head_sha")?;
            if data["sha"].as_str().is_some_and(|s| s != head) {
                return Err(WAIT.into());
            }
            Ok(Self {
                head,
                base: sha("/diff_refs/base_sha")?,
                start: sha("/diff_refs/start_sha")?,
            })
        } else {
            Ok(Self {
                head: sha("/head/sha")?,
                base: sha("/base/sha")?,
                start: String::new(),
            })
        }
    }

    pub(super) fn context(&self, latest: &Self, patch: &str) -> Result<String, String> {
        if self != latest {
            return Err(STALE.into());
        }
        Ok(json!({"sha":self.head,"base":self.base,"start":self.start,"patch":patch}).to_string())
    }

    pub(super) fn comment(
        &self,
        provider: &str,
        route: &str,
        value: &str,
        expected: &str,
    ) -> Result<Request, String> {
        let c: Comment =
            serde_json::from_str(value).map_err(|_| "Проверьте параметры комментария")?;
        if expected != self.head
            || c.expected_base.is_some_and(|b| b != self.base)
            || c.expected_start.is_some_and(|s| s != self.start)
        {
            return Err(STALE.into());
        }
        let old_path = c.old_path.as_deref().unwrap_or(&c.path);
        let left = c.side == "LEFT";
        if (!left && c.side != "RIGHT")
            || c.line == 0
            || !valid_path(&c.path)
            || !valid_path(old_path)
            || c.old_line == Some(0)
            || c.body.trim().is_empty()
            || c.body.len() > 65536
        {
            return Err("Проверьте путь, строку, сторону и текст комментария до 64 КиБ".into());
        }
        let (endpoint, body) = match provider {
            "gitlab" => {
                let mut pos = json!({"position_type":"text","base_sha":self.base,"start_sha":self.start,
                  "head_sha":self.head,"new_path":c.path,"old_path":old_path});
                if left {
                    pos["old_line"] = json!(c.line);
                } else {
                    pos["new_line"] = json!(c.line);
                    if let Some(n) = c.old_line {
                        pos["old_line"] = json!(n);
                    }
                }
                ("discussions", json!({"position":pos,"body":c.body}))
            }
            "forgejo" => {
                let mut point = json!({"path":c.path,"body":c.body});
                point[if left { "old_position" } else { "new_position" }] = json!(c.line);
                (
                    "reviews",
                    json!({"event":"COMMENT","commit_id":self.head,"comments":[point]}),
                )
            }
            "github" => (
                "comments",
                json!({"path":c.path,"line":c.line,"side":c.side,"body":c.body,"commit_id":self.head}),
            ),
            _ => return Err("Неизвестный сервер".into()),
        };
        Ok(Request {
            route: format!("{route}/{endpoint}"),
            body: Some(body),
        })
    }
}

// Read only fixed routes with numeric IDs. Never reuse arbitrary URLs from API responses.
pub(super) fn comments(
    provider: &str,
    route: &str,
    mut read: impl FnMut(&str) -> Result<Value, String>,
) -> Result<String, String> {
    let list = match provider {
        "github" => "comments?per_page=100",
        "gitlab" => "discussions?per_page=100",
        _ => "reviews?limit=50",
    };
    let data = read(&format!("{route}/{list}"))?;
    let rows = data.as_array().ok_or("Недоступны обсуждения")?;
    let mut result = Vec::new();
    let mut truncated = rows.len() >= if provider == "forgejo" { 50 } else { 100 };
    let mut push = |v: &Value| {
        let pos = &v["position"];
        let path = v["path"]
            .as_str()
            .or_else(|| pos["new_path"].as_str())
            .or_else(|| pos["old_path"].as_str())?;
        // GitHub position is a patch offset. Only Forgejo uses it as a file line.
        let num = match provider {
            "forgejo" => pos
                .as_u64()
                .filter(|n| *n > 0)
                .or_else(|| v["original_position"].as_u64().filter(|n| *n > 0)),
            "gitlab" => pos["new_line"]
                .as_u64()
                .or_else(|| pos["old_line"].as_u64()),
            _ => v["line"].as_u64().or_else(|| v["original_line"].as_u64()),
        };
        let author = v["user"]["login"]
            .as_str()
            .or_else(|| v["author"]["username"].as_str())
            .unwrap_or("—");
        let body = v["body"].as_str()?;
        result.push(json!({"path":path,"line":num,"author":author,"body":body}));
        Some(())
    };
    let mut reads = 0;
    for row in rows {
        match provider {
            "gitlab" => {
                for note in row["notes"].as_array().into_iter().flatten() {
                    push(note);
                }
            }
            "forgejo" => {
                if row["comments_count"] == 0 {
                    continue;
                }
                let Some(id) = row["id"].as_u64() else {
                    continue;
                };
                if reads == 10 {
                    truncated = true;
                    break;
                }
                reads += 1;
                let items = read(&format!("{route}/reviews/{id}/comments?limit=100"))?;
                let list = items.as_array().ok_or("Недоступны комментарии ревью")?;
                truncated |= list.len() >= 100;
                for item in list {
                    push(item);
                }
            }
            _ => {
                push(row);
            }
        }
    }
    Ok(json!({"items":result,"truncated":truncated}).to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    fn refs() -> Refs {
        Refs {
            head: "a".repeat(40),
            base: "b".repeat(40),
            start: "c".repeat(40),
        }
    }
    fn comment(side: &str) -> Value {
        json!({"path":"src/new","oldPath":"src/old","side":side,"line":9,"body":"Проверка"})
    }

    #[test]
    fn github_and_forgejo_use_distinct_endpoints_and_line_numbers() {
        let refs = refs();
        for side in ["LEFT", "RIGHT"] {
            let input = comment(side).to_string();
            let req = refs
                .comment("github", "repos/a/b/pulls/3", &input, &refs.head)
                .unwrap();
            assert_eq!(req.route, "repos/a/b/pulls/3/comments");
            assert_eq!(
                req.body.unwrap(),
                json!({"body":"Проверка","path":"src/new","side":side,"line":9,"commit_id":refs.head})
            );
            let req = refs
                .comment("forgejo", "repos/a/b/pulls/3", &input, &refs.head)
                .unwrap();
            assert_eq!(req.route, "repos/a/b/pulls/3/reviews");
            let body = req.body.unwrap();
            assert_eq!(body["event"], "COMMENT");
            assert_eq!(body["commit_id"], refs.head);
            assert_eq!(
                body["comments"][0][if side == "LEFT" {
                    "old_position"
                } else {
                    "new_position"
                }],
                9
            );
        }
    }

    #[test]
    fn gitlab_positions_include_base_and_rename() {
        let refs = refs();
        let route = "projects/a%2Fb/merge_requests/3";
        for (side, old, new) in [
            ("LEFT", Some(9), None),
            ("RIGHT", None, Some(9)),
            ("RIGHT", Some(7), Some(9)),
        ] {
            let mut input = comment(side);
            input["oldLine"] = json!(old);
            let req = refs
                .comment("gitlab", route, &input.to_string(), &refs.head)
                .unwrap();
            assert_eq!(req.route, format!("{route}/discussions"));
            let pos = &req.body.unwrap()["position"];
            assert_eq!(pos["new_path"], "src/new");
            assert_eq!(pos["old_path"], "src/old");
            assert_eq!(pos["base_sha"], refs.base);
            assert_eq!(pos["start_sha"], refs.start);
            assert_eq!(pos["head_sha"], refs.head);
            assert_eq!(pos["old_line"], json!(old));
            assert_eq!(pos["new_line"], json!(new));
        }
    }

    #[test]
    fn reject_invalid_locations_and_stale_reviews() {
        let refs = refs();
        let mut other = super::tests::refs();
        other.base = "d".repeat(40);
        assert!(refs.context(&other, "diff").is_err());
        assert!(refs
            .comment("github", "r", &comment("RIGHT").to_string(), &other.base)
            .is_err());
        for (key, value) in [
            ("line", json!(0)),
            ("path", json!("../x")),
            ("side", json!("LEFTY")),
            ("body", json!(" ")),
            ("expectedBase", json!(other.base)),
        ] {
            let mut data = comment("LEFT");
            data[key] = value;
            assert!(refs
                .comment("github", "r", &data.to_string(), &refs.head)
                .is_err());
        }
        let mut mr = json!({"sha":refs.head,"diff_refs":{"base_sha":refs.base,"start_sha":refs.start,"head_sha":refs.head}});
        assert!(Refs::parse("gitlab", &mr).is_ok());
        mr["sha"] = json!(other.base);
        assert!(Refs::parse("gitlab", &mr).is_err());
    }

    #[test]
    fn read_line_discussions_without_following_external_urls() {
        let s = comments("forgejo", "repos/a/b/pulls/5", |path| match path {
            "repos/a/b/pulls/5/reviews?limit=50" => {
                Ok(json!([{"id":4,"url":"https://example.invalid"},{"id":5,"comments_count":0}]))
            }
            "repos/a/b/pulls/5/reviews/4/comments?limit=100" => {
                Ok(json!([{"path":"x","body":"hello","user":{"login":"abc"},"position":0,"original_position":42}]))
            }
            _ => panic!("Unexpected path {path}"),
        })
        .unwrap();
        let value: Value = serde_json::from_str(&s).unwrap();
        assert_eq!(value["items"][0]["author"], "abc");
        assert_eq!(value["items"][0]["body"], "hello");
        assert_eq!(value["items"][0]["line"], 42);
        assert_eq!(value["truncated"], false);
    }
}
