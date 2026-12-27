//! Git runs with LC_ALL=C. Keep translated guidance separate from its diagnostic.
use crate::i18n::{text, Message};
use std::io::{self, Read};

pub const GIT_DETAIL: &str = "\nGit: ";

pub(super) fn read_error(mut stream: impl Read) -> String {
    let mut bytes = Vec::new();
    let _ = stream.by_ref().take(65536).read_to_end(&mut bytes);
    let _ = io::copy(&mut stream, &mut io::sink());
    String::from_utf8_lossy(&bytes).trim().to_owned()
}

fn explain(raw: &str) -> Option<Message> {
    let lower = raw.to_ascii_lowercase();
    let has = |parts: &[&str]| parts.iter().any(|p| lower.contains(p));
    Some(
        if has(&[
            "authentication failed",
            "could not read username",
            "could not read password",
            "invalid username or password",
            "http basic: access denied",
            "returned error: 401",
        ]) {
            [
                "Git could not sign in. Check your credentials or token.",
                "Git не смог войти на сервер. Проверьте учётные данные или токен.",
                "Git 登录失败，请检查凭据或令牌。",
                "Git-Anmeldung fehlgeschlagen. Zugangsdaten oder Token prüfen.",
                "Connexion Git refusée. Vérifiez vos identifiants ou votre jeton.",
                "تعذر تسجيل الدخول. تحقق من بيانات الاعتماد أو الرمز.",
                "Git no pudo iniciar sesión. Revisa las credenciales o el token.",
            ]
        } else if has(&[
            "permission denied (publickey",
            "no supported authentication methods",
        ]) {
            [
                "The server rejected the SSH key. Check your key and SSH agent.",
                "Сервер отклонил SSH-ключ. Проверьте ключ и SSH-агент.",
                "服务器拒绝了 SSH 密钥，请检查密钥与代理。",
                "SSH-Schlüssel abgelehnt. Schlüssel und Agent prüfen.",
                "Clé SSH refusée. Vérifiez la clé et l’agent SSH.",
                "رفض الخادم مفتاح SSH. تحقق من المفتاح والوكيل.",
                "El servidor rechazó la clave SSH. Revisa la clave y el agente.",
            ]
        } else if has(&[
            "host key verification failed",
            "remote host identification has changed",
        ]) {
            ["Verify the server's SSH fingerprint before connecting.","Не удалось подтвердить подлинность сервера. Сверьте отпечаток SSH-ключа с администратором.","请先核对服务器 SSH 指纹。","SSH-Fingerabdruck des Servers prüfen.","Vérifiez l’empreinte SSH du serveur.","تحقق من بصمة SSH للخادم.","Verifica la huella SSH del servidor."]
        } else if has(&[
            "certificate problem",
            "certificate verify failed",
            "certificate verification failed",
            "self-signed certificate",
        ]) {
            [
                "Git could not verify the server certificate.",
                "Git не смог проверить сертификат сервера.",
                "Git 无法验证服务器证书。",
                "Git konnte das Serverzertifikat nicht prüfen.",
                "Git ne peut pas vérifier le certificat du serveur.",
                "تعذر التحقق من شهادة الخادم.",
                "Git no pudo verificar el certificado del servidor.",
            ]
        } else if has(&[
            "could not resolve host",
            "could not resolve hostname",
            "could not resolve proxy",
            "name or service not known",
        ]) {
            [
                "Server name not resolved. Check the address, DNS and VPN.",
                "Не удалось определить адрес сервера. Проверьте имя хоста, DNS и VPN.",
                "无法解析服务器名，请检查地址、DNS 和 VPN。",
                "Servername unbekannt. Adresse, DNS und VPN prüfen.",
                "Nom introuvable. Vérifiez l’adresse, le DNS et le VPN.",
                "تعذر تحديد عنوان الخادم. تحقق من DNS وVPN.",
                "No se pudo resolver el servidor. Revisa la dirección, DNS y VPN.",
            ]
        } else if has(&[
            "timed out",
            "failed to connect",
            "connection refused",
            "connection reset",
            "network is unreachable",
            "remote end hung up",
            "early eof",
            "couldn't connect",
        ]) {
            ["Connection failed. Check the network and server availability.","Не удалось установить или сохранить соединение. Проверьте сеть и доступность сервера.","连接失败，请检查网络和服务器。","Verbindung fehlgeschlagen. Netzwerk und Server prüfen.","Connexion interrompue. Vérifiez le réseau et le serveur.","فشل الاتصال. تحقق من الشبكة والخادم.","Falló la conexión. Revisa la red y el servidor."]
        } else if has(&[
            "repository not found",
            "could not read from remote repository",
            "returned error: 403",
            "returned error: 404",
            "access denied",
            "does not appear to be a git repository",
        ]) {
            [
                "Repository unavailable. Check the remote address and your access.",
                "Репозиторий недоступен. Проверьте адрес и права доступа.",
                "仓库不可用，请检查地址和权限。",
                "Repository nicht verfügbar. Adresse und Rechte prüfen.",
                "Dépôt inaccessible. Vérifiez l’adresse et vos droits.",
                "المستودع غير متاح. تحقق من العنوان والصلاحيات.",
                "Repositorio no disponible. Revisa la dirección y los permisos.",
            ]
        } else if has(&[
            "non-fast-forward",
            "fetch first",
            "tip of your current branch is behind",
            "not possible to fast-forward",
            "divergent branches",
        ]) {
            ["The branches differ. Fetch and compare their histories before continuing.","Ветки разошлись или локальная отстаёт. Извлеките изменения и сравните историю веток.","分支历史不同，请先抓取并比较。","Die Zweige unterscheiden sich. Änderungen abrufen und vergleichen.","Les branches diffèrent. Récupérez et comparez les historiques.","تختلف الفروع. اجلب التغييرات وقارن السجل.","Las ramas difieren. Recupera los cambios y compara el historial."]
        } else if has(&[
            "would be overwritten",
            "would be lost",
            "please commit your changes or stash",
        ]) {
            ["Save or stash your local changes first. They could be overwritten.","Операция может затереть локальные файлы. Сначала сохраните изменения или отложите их.","本地文件可能被覆盖，请先保存或储藏更改。","Lokale Dateien könnten überschrieben werden. Änderungen zuerst sichern.","Des fichiers locaux risquent d’être écrasés. Sauvegardez vos changements.","قد تُستبدل ملفات محلية. احفظ التغييرات أولاً.","Podrían sobrescribirse archivos locales. Guarda los cambios primero."]
        } else if has(&[
            "unmerged files",
            "fix conflicts",
            "automatic merge failed",
            "resolve your current index",
            "merge conflict",
            "conflict (",
            "resolve all conflicts",
        ]) {
            [
                "Resolve the file conflicts before continuing.",
                "Сначала разрешите конфликты в файлах и отметьте их как решённые.",
                "请先解决文件冲突。",
                "Zuerst Dateikonflikte lösen.",
                "Résolvez les conflits avant de continuer.",
                "حل تعارضات الملفات أولاً.",
                "Resuelve los conflictos antes de continuar.",
            ]
        } else if has(&[
            "index.lock",
            "another git process",
            "could not lock config file",
            "cannot lock ref",
        ]) {
            ["Git could not acquire a lock. Check for other Git operations and refresh.","Git не смог заблокировать данные для записи. Проверьте, нет ли другой операции Git, и обновите статус.","Git 无法加锁，请检查其他 Git 操作并刷新。","Git-Sperre fehlgeschlagen. Andere Vorgänge prüfen und aktualisieren.","Verrouillage impossible. Vérifiez les autres opérations Git et actualisez.","تعذر القفل. تحقق من عمليات Git الأخرى وحدّث الحالة.","Git no pudo bloquear los datos. Comprueba otras operaciones y actualiza."]
        } else if has(&["dubious ownership", "unsafe repository"]) {
            [
                "Git does not trust the folder owner. Verify ownership before proceeding.",
                "Git не доверяет владельцу папки. Проверьте, кому принадлежит репозиторий.",
                "Git 不信任该目录，请检查所有者。",
                "Git vertraut dem Ordner nicht. Eigentümer prüfen.",
                "Git ne reconnaît pas le propriétaire du dossier. Vérifiez-le.",
                "تحقق من مالك المجلد قبل المتابعة.",
                "Git no confía en el propietario de la carpeta. Verifícalo.",
            ]
        } else if has(&[
            "please tell me who you are",
            "author identity unknown",
            "unable to auto-detect email",
            "committer identity unknown",
        ]) {
            [
                "Set the Git author name and email before committing.",
                "Укажите имя и почту автора в настройках Git.",
                "请设置 Git 作者姓名和邮箱。",
                "Git-Name und E-Mail einrichten.",
                "Configurez le nom et l’adresse e-mail dans Git.",
                "حدد اسم المؤلف وبريده في Git.",
                "Configura el nombre y correo del autor en Git.",
            ]
        } else if has(&[
            "no upstream branch",
            "no tracking information",
            "no upstream configured",
        ]) {
            [
                "Choose a remote branch to track.",
                "Укажите, какую удалённую ветку должна отслеживать локальная.",
                "请选择要跟踪的远程分支。",
                "Zu verfolgenden Remote-Zweig auswählen.",
                "Choisissez la branche distante à suivre.",
                "حدد الفرع البعيد للتتبع.",
                "Elige la rama remota que se debe seguir.",
            ]
        } else if has(&[
            "couldn't find remote ref",
            "unknown revision",
            "bad revision",
            "not a valid object",
            "invalid reference",
            "did not match any file",
            "bad object",
        ]) {
            [
                "Git could not find the specified branch, commit or path. Refresh the repository.",
                "Git не нашёл указанную ветку, коммит или путь. Обновите данные репозитория.",
                "未找到分支、提交或路径，请刷新仓库。",
                "Zweig, Commit oder Pfad nicht gefunden. Repository aktualisieren.",
                "Branche, commit ou chemin introuvable. Actualisez le dépôt.",
                "لم يتم العثور على الفرع أو الالتزام أو المسار. حدّث المستودع.",
                "No se encontró la rama, el commit o la ruta. Actualiza el repositorio.",
            ]
        } else if has(&[
            "protected branch",
            "pre-receive hook declined",
            "remote rejected",
        ]) {
            [
                "The server rejected the update. Check branch rules and permissions.",
                "Сервер отклонил изменения. Проверьте правила ветки и права на отправку.",
                "服务器拒绝更新，请检查分支规则和权限。",
                "Server hat die Änderung abgelehnt. Regeln und Rechte prüfen.",
                "Mise à jour refusée. Vérifiez les règles et les droits.",
                "رفض الخادم التحديث. تحقق من القواعد والصلاحيات.",
                "El servidor rechazó el cambio. Revisa las reglas y los permisos.",
            ]
        } else if has(&["not a git repository"]) {
            [
                "Open a Git repository or choose its root folder.",
                "Откройте репозиторий Git или выберите его корневую папку.",
                "请选择 Git 仓库根目录。",
                "Git-Repository oder Stammordner öffnen.",
                "Ouvrez le dossier racine du dépôt Git.",
                "اختر المجلد الرئيسي لمستودع Git.",
                "Abre la carpeta raíz del repositorio Git.",
            ]
        } else if has(&["no space left on device", "disk full"]) {
            [
                "Free up disk space and try again.",
                "На диске закончилось место. Освободите место и повторите операцию.",
                "磁盘空间不足，请释放空间后重试。",
                "Speicherplatz freigeben und erneut versuchen.",
                "Libérez de l’espace disque puis réessayez.",
                "حرر مساحة على القرص ثم أعد المحاولة.",
                "Libera espacio en disco e inténtalo de nuevo.",
            ]
        } else if has(&[
            "permission denied",
            "read-only file system",
            "access is denied",
        ]) {
            [
                "Access denied. Check file permissions and locks.",
                "Доступ запрещён. Проверьте права на файлы и блокировки.",
                "访问被拒绝，请检查文件权限和锁。",
                "Zugriff verweigert. Dateirechte und Sperren prüfen.",
                "Accès refusé. Vérifiez les droits et verrous des fichiers.",
                "رُفض الوصول. تحقق من أذونات الملفات والأقفال.",
                "Acceso denegado. Revisa los permisos y bloqueos.",
            ]
        } else if has(&[
            "patch does not apply",
            "patch failed",
            "does not match index",
        ]) {
            [
                "The patch no longer matches the file. Refresh the diff.",
                "Файл изменился, и правка больше не подходит. Обновите сравнение.",
                "补丁不匹配，请刷新差异。",
                "Patch passt nicht mehr. Vergleich aktualisieren.",
                "Le correctif ne correspond plus au fichier. Actualisez la comparaison.",
                "التصحيح لا يطابق الملف. حدّث المقارنة.",
                "El parche ya no coincide. Actualiza la comparación.",
            ]
        } else if has(&["already exists", "already a branch", "already a tag"]) {
            [
                "That name or destination is already in use. Choose another.",
                "Это имя или путь уже заняты. Выберите другое имя или папку.",
                "名称或路径已被使用，请另选。",
                "Name oder Ziel bereits vergeben. Anderes Ziel wählen.",
                "Ce nom ou cet emplacement est déjà utilisé. Choisissez-en un autre.",
                "الاسم أو المسار مستخدم. اختر غيره.",
                "El nombre o la ruta ya existen. Elige otro.",
            ]
        } else if has(&[
            "already checked out",
            "used by worktree",
            "is checked out at",
        ]) {
            [
                "The branch is open in another worktree. Switch branches there first.",
                "Ветка уже открыта в другом рабочем дереве. Сначала переключите ветку там.",
                "分支已在其他工作树中打开，请先在那里切换分支。",
                "Zweig in anderem Arbeitsbaum geöffnet. Dort zuerst wechseln.",
                "Branche ouverte dans un autre arbre de travail. Changez-y de branche.",
                "الفرع مفتوح في شجرة عمل أخرى. بدّل الفرع هناك أولاً.",
                "La rama está abierta en otro árbol de trabajo. Cámbiala allí primero.",
            ]
        } else if has(&["failed to sign", "gpg failed", "signing failed"]) {
            [
                "Git could not sign the change. Check your signing key and agent.",
                "Не удалось создать подпись. Проверьте ключ подписи и доступность агента.",
                "签名失败，请检查密钥和代理。",
                "Signieren fehlgeschlagen. Schlüssel und Agent prüfen.",
                "Signature impossible. Vérifiez la clé et l’agent.",
                "تعذر التوقيع. تحقق من مفتاح التوقيع والوكيل.",
                "No se pudo firmar. Comprueba la clave y el agente.",
            ]
        } else if has(&[
            "not a valid branch name",
            "not a valid tag name",
            "not a valid ref",
        ]) {
            [
                "Git rejected the name. Check the branch or tag name.",
                "Git отклонил имя. Проверьте название ветки или тега.",
                "请检查分支或标签名称。",
                "Zweig- oder Tag-Namen prüfen.",
                "Vérifiez le nom de la branche ou de l’étiquette.",
                "تحقق من اسم الفرع أو الوسم.",
                "Comprueba el nombre de la rama o etiqueta.",
            ]
        } else if has(&["nothing to commit", "no changes added to commit"]) {
            [
                "Stage changes before creating a commit.",
                "Нет подготовленных изменений. Добавьте файлы в индекс перед коммитом.",
                "请先暂存更改。",
                "Änderungen vor dem Commit vormerken.",
                "Indexez les modifications avant le commit.",
                "أضف التغييرات إلى الفهرس أولاً.",
                "Prepara los cambios antes del commit.",
            ]
        } else {
            return None;
        },
    )
}

fn safe_line(line: &str) -> bool {
    let s = line.to_ascii_lowercase();
    !s.contains('@')
        && !s.contains("://")
        && ![
            "authorization",
            "bearer ",
            "password",
            "token=",
            "token:",
            "access token",
            "cookie",
            "oauth",
            "secret=",
            "secret:",
            "private key",
            "ghp_",
            "github_pat_",
            "glpat-",
            "x-api-key",
            "extraheader",
            "credential",
            "basic ",
            "bad config line",
            "private-token",
            "proxy-authorization",
        ]
        .iter()
        .any(|key| s.contains(key))
}

pub(super) fn describe(raw: &str, fallback: &str, project: bool) -> String {
    let reason = explain(raw);
    let summary = reason.map(text).unwrap_or(fallback);
    // Background scans must never relay arbitrary output from a remote, hook or config.
    let details = raw
        .lines()
        .map(|line| {
            // Keep the Git reason, even when the location contains user info or private paths.
            if line.contains("://") || line.contains('@') {
                for prefix in [
                    "fatal: Authentication failed",
                    "fatal: could not read Username",
                ] {
                    if line.starts_with(prefix) {
                        return prefix;
                    }
                }
                if let Some((_, tail)) = line.rsplit_once("': ") {
                    if explain(tail).is_some() && safe_line(tail) {
                        return tail;
                    }
                }
                if let Some((_, tail)) = line.rsplit_once(": Permission denied (publickey") {
                    if tail.ends_with(").") {
                        return "Permission denied (publickey).";
                    }
                }
            }
            line
        })
        .filter(|line| {
            safe_line(line)
                && (!project
                    || (line.starts_with("fatal: ")
                        || line.starts_with("error: ")
                        || line.starts_with("ssh: ")
                        || line.starts_with("Permission denied (publickey")
                        || line.starts_with("Host key verification failed")
                        || line.starts_with("Could not resolve host")
                        || line.starts_with("Failed to connect")
                        || line.starts_with("SSL certificate problem"))
                        && !line.contains("://")
                        && explain(line) == reason
                        && reason.is_some())
        })
        .map(|s| {
            s.chars()
                .filter(|c| !c.is_control() || *c == '\t')
                .collect::<String>()
        })
        .collect::<Vec<_>>()
        .join("\n");
    if details.trim().is_empty() {
        return summary.into();
    }
    format!("{summary}{GIT_DETAIL}{details}")
}

pub(super) fn failure(raw: &str) -> String {
    describe(
        raw,
        text([
            "Git could not complete the operation.",
            "Git не смог завершить операцию.",
            "Git 无法完成操作，请查看下方详情。",
            "Git konnte den Vorgang nicht abschließen. Details siehe unten.",
            "Git n’a pas pu terminer l’opération. Consultez le détail ci-dessous.",
            "لم يتمكن Git من إكمال العملية. راجع التفاصيل أدناه.",
            "Git no pudo completar la operación. Consulta los detalles.",
        ]),
        false,
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn classifies_and_keeps_details() {
        for (error, russian) in [
            ("fatal: Authentication failed", "токен"),
            (
                "error: failed to push some refs\n ! [rejected] main -> main (non-fast-forward)",
                "вет",
            ),
            (
                "fatal: Unable to create 'a/.git/index.lock': File exists",
                "заблокировать",
            ),
            (
                "error: Your local changes would be overwritten by checkout",
                "затереть",
            ),
            ("fatal: Could not resolve host: example.org", "dns"),
        ] {
            let message = explain(error).unwrap();
            assert!(message[1].to_lowercase().contains(russian));
            assert!(message.iter().all(|s| !s.is_empty()));
            assert_eq!(failure(error).split_once(GIT_DETAIL).unwrap().1, error);
        }
        let other = "fatal: uncommon diagnostic <test>";
        assert!(failure(other).ends_with(other));
    }
    #[test]
    fn actual_git_error_keeps_its_original_line() {
        let dir = tempfile::tempdir().unwrap();
        let err = super::super::process::run(
            dir.path().to_str().unwrap(),
            &["rev-parse", "--verify", "refs/heads/missing"],
        )
        .unwrap_err();
        let (summary, diagnostic) = err.split_once(GIT_DETAIL).unwrap();
        assert!(!summary.is_empty());
        assert!(diagnostic.starts_with("fatal:"));
    }
    #[test]
    fn private_details_never_reach_the_catalog() {
        let diagnostic="fatal: unable to access 'https://user:pass@private/path?token=test': Could not resolve host: example.org";
        for project in [false, true] {
            let output = describe(diagnostic, "fallback", project);
            assert!(output.ends_with("Could not resolve host: example.org"));
            assert!(!output.contains("pass"));
            assert!(!output.contains("private"));
            assert!(!failure("Authorization: Bearer abc").contains("abc"));
        }
        assert_eq!(
            describe("remote: private hook data", "fallback", true),
            "fallback"
        );
    }
}
