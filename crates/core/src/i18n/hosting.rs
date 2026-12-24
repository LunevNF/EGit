//! Hosting and OAuth messages. Language order follows shell::LANGUAGES.
pub(crate) const PROJECT_NAME: [&str; 7] = [
    "Check the repository name and owner",
    "Проверьте имя проекта и владельца",
    "请检查仓库名和所有者",
    "Repository und Besitzer prüfen",
    "Vérifiez le dépôt et son propriétaire",
    "تحقق من المستودع والمالك",
    "Verifica el repositorio y propietario",
];
pub(crate) const NAME_REQUIRED: [&str; 7] = [
    "Enter a name or owner/name",
    "Укажите имя или владельца и имя",
    "请输入名称或所有者/名称",
    "Name oder Besitzer/Name eingeben",
    "Indiquez le nom ou propriétaire/nom",
    "أدخل الاسم أو المالك/الاسم",
    "Indica nombre o propietario/nombre",
];
pub(crate) const NAMESPACE: [&str; 7] = [
    "A GitLab group requires a numeric namespace_id",
    "Для группы GitLab укажите числовой namespace_id",
    "GitLab 组需要数字 namespace_id",
    "GitLab-Gruppe benötigt numerische namespace_id",
    "Groupe GitLab : namespace_id numérique requis",
    "تحتاج مجموعة GitLab إلى namespace_id رقمي",
    "El grupo GitLab requiere namespace_id numérico",
];
pub(crate) const OWNER_REQUIRED: [&str; 7] = [
    "Enter owner/project",
    "Укажите владельца и проект через /",
    "请输入所有者/项目",
    "Besitzer/Projekt eingeben",
    "Indiquez propriétaire/projet",
    "أدخل المالك/المشروع",
    "Indica propietario/proyecto",
];
pub(crate) const REQUEST_NUMBER: [&str; 7] = [
    "Enter the PR or MR number",
    "Укажите номер PR или MR",
    "输入 PR 或 MR 编号",
    "PR- oder MR-Nummer eingeben",
    "Indiquez le numéro PR ou MR",
    "أدخل رقم PR أو MR",
    "Indica el número de PR o MR",
];
pub(crate) const INVALID_REQUEST: [&str; 7] = [
    "Check action, title, branches or tag",
    "Проверьте операцию, заголовок и ветки или тег",
    "检查操作、标题、分支或标签",
    "Aktion, Titel, Zweige oder Tag prüfen",
    "Vérifiez action, titre, branches ou tag",
    "تحقق من الإجراء والعنوان والفروع أو الوسم",
    "Verifica acción, título, ramas o etiqueta",
];
pub(crate) const UNKNOWN_HOST: [&str; 7] = [
    "Unknown server",
    "Неизвестный сервер",
    "未知服务器",
    "Unbekannter Server",
    "Serveur inconnu",
    "خادم غير معروف",
    "Servidor desconocido",
];
pub(crate) const PROFILE_CHANGED: [&str; 7] = [
    "Settings changed. Reopen the profile.",
    "Настройки изменились. Откройте профиль заново",
    "设置已更改。请重新打开配置。",
    "Einstellungen geändert. Profil erneut öffnen.",
    "Réglages modifiés. Rouvrez le profil.",
    "تغيرت الإعدادات. افتح الملف مجددا.",
    "Cambió la configuración. Abre el perfil de nuevo.",
];
pub(crate) const SET_CLIENT: [&str; 7] = [
    "Set the server URL and Client ID in Accounts",
    "Откройте «Аккаунты» и укажите адрес сервера и Client ID",
    "在账户中配置服务器地址和 Client ID",
    "Server und Client ID unter Konten eintragen",
    "Dans Comptes, indiquez serveur et Client ID",
    "حدد عنوان الخادم و Client ID في الحسابات",
    "Indica servidor y Client ID en Cuentas",
];
pub(crate) const UNSET_TOKEN: [&str; 7] = [
    "Remove the environment token before browser sign-in",
    "Задан токен окружения. Уберите его для входа через браузер",
    "浏览器登录前请移除环境令牌",
    "Vor Browser-Anmeldung Umgebungstoken entfernen",
    "Retirez le jeton externe avant la connexion web",
    "أزل رمز البيئة قبل الدخول بالمتصفح",
    "Quita el token del entorno para acceder por navegador",
];
pub(crate) const DEVICE_ONLY: [&str; 7] = [
    "Device Flow is only available on GitHub",
    "Device Flow доступен только на GitHub",
    "仅 GitHub 支持 Device Flow",
    "Device Flow nur für GitHub",
    "Device Flow uniquement sur GitHub",
    "Device Flow متاح في GitHub فقط",
    "Device Flow solo está disponible en GitHub",
];
pub(crate) const ENV_TOKEN: [&str; 7] = [
    "environment token",
    "токен окружения",
    "环境令牌",
    "Umgebungstoken",
    "jeton externe",
    "رمز البيئة",
    "token del entorno",
];
pub(crate) const NO_TOKEN: [&str; 7] = [
    "no token",
    "без токена",
    "无令牌",
    "kein Token",
    "sans jeton",
    "دون رمز",
    "sin token",
];
pub(crate) const SIGN_IN: [&str; 7] = [
    "Sign in to the server",
    "Войдите на сервер",
    "请登录服务器",
    "Am Server anmelden",
    "Connectez-vous au serveur",
    "سجل الدخول إلى الخادم",
    "Inicia sesión en el servidor",
];
pub(crate) const LOGIN_HTTP: [&str; 7] = [
    "Sign-in check HTTP {}",
    "Проверка входа HTTP {}",
    "登录检查 HTTP {}",
    "Anmeldung prüfen HTTP {}",
    "Connexion HTTP {}",
    "فحص الدخول HTTP {}",
    "Verificar acceso HTTP {}",
];
pub(crate) const READ_PROFILE: [&str; 7] = [
    "Cannot read profile",
    "Не удалось прочитать профиль",
    "无法读取配置",
    "Profil unlesbar",
    "Profil illisible",
    "تعذرت قراءة الملف",
    "No se pudo leer el perfil",
];
pub(crate) const MISSING_NAME: [&str; 7] = [
    "Server returned no username",
    "Сервер не вернул имя",
    "服务器未返回用户名",
    "Server lieferte keinen Namen",
    "Nom absent de la réponse",
    "لم يرجع الخادم اسما",
    "El servidor no devolvió nombre",
];
pub(crate) const READ_REVIEW_STATUS: [&str; 7] = [
    "Review request failed: {}",
    "Ошибка чтения ревью: {}",
    "评审请求失败: {}",
    "Review fehlgeschlagen: {}",
    "Échec de la revue: {}",
    "فشلت المراجعة: {}",
    "Error de revisión: {}",
];
pub(crate) const READ_REVIEW: [&str; 7] = [
    "Cannot read review",
    "Невозможно прочитать данные ревью",
    "无法读取评审",
    "Review unlesbar",
    "Revue illisible",
    "تعذرت قراءة المراجعة",
    "No se pudo leer la revisión",
];
pub(crate) const TOKEN_REQUIRED: [&str; 7] = [
    "Set {}_TOKEN to write",
    "Для записи задайте {}_TOKEN",
    "写入需要 {}_TOKEN",
    "Zum Schreiben {}_TOKEN setzen",
    "Définissez {}_TOKEN pour écrire",
    "حدد {}_TOKEN للكتابة",
    "Define {}_TOKEN para escribir",
];
pub(crate) const SERVER_ERROR: [&str; 7] = [
    "Server returned {}. Check project, permissions and server state before retrying.",
    "Ответ сервера {}. Проверьте проект, права и состояние на сервере перед повтором.",
    "服务器返回 {}。请检查项目、权限和服务器状态后重试。",
    "Serverantwort {}. Projekt, Rechte und Status vor erneutem Versuch prüfen.",
    "Réponse {}. Vérifiez projet, droits et état du serveur avant de réessayer.",
    "رد الخادم {}. تحقق من المشروع والصلاحيات والحالة قبل المحاولة.",
    "Respuesta {}. Verifica proyecto, permisos y estado antes de reintentar.",
];
pub(crate) const ACCEPTED: [&str; 7] = [
    "Request accepted. Refresh the PR.",
    "Запрос принят. Обновите состояние PR.",
    "已接受请求。请刷新 PR。",
    "Anfrage angenommen. PR aktualisieren.",
    "Demande acceptée. Actualisez le PR.",
    "قبل الطلب. حدث PR.",
    "Solicitud aceptada. Actualiza el PR.",
];
pub(crate) const APPROVED: [&str; 7] = [
    "Approval sent",
    "Одобрение отправлено",
    "已发送批准",
    "Zustimmung gesendet",
    "Approbation envoyée",
    "أرسلت الموافقة",
    "Aprobación enviada",
];
pub(crate) const PATCH_UTF8: [&str; 7] = [
    "Patch is not UTF-8",
    "Патч не в UTF-8",
    "补丁不是 UTF-8",
    "Patch ist nicht UTF-8",
    "Patch non UTF-8",
    "الرقعة ليست UTF-8",
    "El parche no es UTF-8",
];
pub(crate) const PATCH_FORMAT: [&str; 7] = [
    "Patch too large or unsupported",
    "Патч слишком большой или имеет неизвестный формат",
    "补丁过大或格式未知",
    "Patch zu groß oder unbekannt",
    "Patch trop grand ou inconnu",
    "الرقعة كبيرة أو غير معروفة",
    "Parche demasiado grande o desconocido",
];
pub(crate) const API_RESPONSE: [&str; 7] = [
    "Cannot read API response. Check the result on the server.",
    "Невозможно прочитать ответ API. Проверьте результат на сервере.",
    "无法读取 API 响应。请在服务器上检查结果。",
    "API-Antwort unlesbar. Ergebnis am Server prüfen.",
    "Réponse API illisible. Vérifiez le résultat sur le serveur.",
    "رد API غير مقروء. تحقق من النتيجة على الخادم.",
    "Respuesta API ilegible. Verifica el resultado en el servidor.",
];
pub(crate) const VISIBILITY: [&str; 7] = [
    "Visibility unconfirmed. Check repository settings.",
    "Сервер не подтвердил видимость. Проверьте настройки проекта.",
    "可见性未确认。请检查仓库设置。",
    "Sichtbarkeit unbestätigt. Projekteinstellungen prüfen.",
    "Visibilité non confirmée. Vérifiez les réglages.",
    "الرؤية غير مؤكدة. تحقق من الإعدادات.",
    "Visibilidad sin confirmar. Verifica los ajustes.",
];
pub(crate) const MISSING_URL: [&str; 7] = [
    "Server returned no URL",
    "Сервер не вернул URL",
    "服务器未返回链接",
    "Server lieferte keine URL",
    "Aucune URL reçue",
    "لم يرجع الخادم رابطا",
    "El servidor no devolvió URL",
];
pub(crate) const INVALID_RESPONSE: [&str; 7] = [
    "Invalid server response",
    "Неверный ответ сервера",
    "服务器响应无效",
    "Ungültige Serverantwort",
    "Réponse invalide",
    "رد الخادم غير صالح",
    "Respuesta inválida",
];
pub(crate) const MERGED: [&str; 7] = [
    "Changes merged",
    "Изменения объединены",
    "已合并",
    "Änderungen zusammengeführt",
    "Modifications fusionnées",
    "دمجت التغييرات",
    "Cambios fusionados",
];
pub(crate) const UNCONFIRMED: [&str; 7] = [
    "Merge not confirmed. Refresh the PR/MR.",
    "Сервер не подтвердил слияние. Обновите PR/MR.",
    "合并未确认。请刷新 PR/MR。",
    "Merge unbestätigt. PR/MR aktualisieren.",
    "Fusion non confirmée. Actualisez le PR/MR.",
    "لم يؤكد الدمج. حدث PR/MR.",
    "Fusión sin confirmar. Actualiza PR/MR.",
];
pub(crate) const COMMENT_SENT: [&str; 7] = [
    "Comment sent",
    "Комментарий отправлен",
    "已发送评论",
    "Kommentar gesendet",
    "Commentaire envoyé",
    "أرسل التعليق",
    "Comentario enviado",
];
pub(crate) const CHECKS_UNAVAILABLE: [&str; 7] = [
    "Checks unavailable",
    "Недоступны проверки",
    "检查不可用",
    "Prüfungen nicht verfügbar",
    "Contrôles indisponibles",
    "الفحوص غير متاحة",
    "Comprobaciones no disponibles",
];
pub(crate) const NO_CHECKS: [&str; 7] = [
    "No checks",
    "Нет проверок",
    "无检查",
    "Keine Prüfungen",
    "Aucun contrôle",
    "لا فحوص",
    "Sin comprobaciones",
];
pub(crate) const EMPTY_LIST: [&str; 7] = [
    "Empty list",
    "Список пуст",
    "空列表",
    "Leere Liste",
    "Liste vide",
    "قائمة فارغة",
    "Lista vacía",
];
#[cfg(feature = "acceptance")]
pub(crate) const TEST_PROJECT: [&str; 7] = [
    "Test project required",
    "Нужен тестовый проект",
    "需要测试项目",
    "Testprojekt erforderlich",
    "Projet test requis",
    "يلزم مشروع اختبار",
    "Proyecto de prueba necesario",
];
#[cfg(feature = "acceptance")]
pub(crate) const TEST_ONLY: [&str; 7] = [
    "Only test projects allowed",
    "Разрешены только тестовые проекты",
    "仅允许测试项目",
    "Nur Testprojekte erlaubt",
    "Projets test uniquement",
    "مشاريع الاختبار فقط",
    "Solo proyectos de prueba",
];
#[cfg(feature = "acceptance")]
pub(crate) const PRIVATE_TEST: [&str; 7] = [
    "Use a personal private test project",
    "Нужен личный приватный тестовый проект",
    "请使用个人私有测试项目",
    "Privates eigenes Testprojekt wählen",
    "Utilisez un projet test privé personnel",
    "استخدم مشروع اختبار شخصيا خاصا",
    "Usa un proyecto privado personal de prueba",
];
#[cfg(feature = "acceptance")]
pub(crate) const TEST_BRANCH: [&str; 7] = [
    "Check test branch and SHA",
    "Проверьте тестовую ветку и SHA",
    "检查测试分支和 SHA",
    "Testzweig und SHA prüfen",
    "Vérifiez branche test et SHA",
    "تحقق من فرع الاختبار و SHA",
    "Verifica rama de prueba y SHA",
];
#[cfg(feature = "acceptance")]
pub(crate) const NON_MAIN: [&str; 7] = [
    "Default branch differs from main. Check the project.",
    "Основная ветка отличается от main. Проверьте проект",
    "默认分支不是 main。请检查项目。",
    "Standardzweig weicht von main ab. Projekt prüfen.",
    "Branche par défaut différente de main. Vérifiez le projet.",
    "الفرع الافتراضي ليس main. تحقق من المشروع.",
    "Rama predeterminada distinta de main. Verifica el proyecto.",
];
#[cfg(feature = "acceptance")]
pub(crate) const NO_TEST_SHA: [&str; 7] = [
    "Missing test commit SHA",
    "Нет SHA тестового коммита",
    "缺少测试提交 SHA",
    "Testcommit-SHA fehlt",
    "SHA du commit test absent",
    "معرف SHA للاختبار مفقود",
    "Falta SHA del commit de prueba",
];
pub(crate) const PATCH_REQUEST: [&str; 7] = [
    "Patch request unavailable",
    "Недоступен запрос патча",
    "补丁请求不可用",
    "Patch-Anfrage nicht verfügbar",
    "Requête de patch indisponible",
    "طلب الرقعة غير متاح",
    "Solicitud de parche no disponible",
];
pub(crate) const GITLAB_PATCH: [&str; 7] = [
    "Cannot get full GitLab patch",
    "Не удалось получить полный патч GitLab",
    "无法获取完整 GitLab 补丁",
    "GitLab-Patch unvollständig",
    "Patch GitLab incomplet",
    "رقعة GitLab غير كاملة",
    "Parche GitLab incompleto",
];
pub(crate) const PAGE_SEQUENCE: [&str; 7] = [
    "Missing diff pages",
    "Неполная последовательность страниц diff",
    "缺少差异页",
    "Diff-Seiten fehlen",
    "Pages de diff manquantes",
    "صفحات الفروق ناقصة",
    "Faltan páginas del diff",
];
pub(crate) const TOO_MANY_FILES: [&str; 7] = [
    "Too many MR files. Check the full patch on the server.",
    "В MR слишком много файлов. Проверьте полный патч на сервере.",
    "MR 文件过多。请在服务器上查看完整补丁。",
    "Zu viele MR-Dateien. Patch am Server prüfen.",
    "Trop de fichiers. Vérifiez le patch sur le serveur.",
    "ملفات كثيرة. راجع الرقعة في الخادم.",
    "Demasiados archivos. Verifica el parche en el servidor.",
];
pub(crate) const AMBIGUOUS_PATH: [&str; 7] = [
    "Ambiguous patch path",
    "Неоднозначный путь в патче",
    "补丁路径有歧义",
    "Mehrdeutiger Patchpfad",
    "Chemin ambigu",
    "مسار ملتبس",
    "Ruta ambigua",
];
pub(crate) const TRUNCATED: [&str; 7] = [
    "GitLab patch for {} is incomplete. Check the server.",
    "GitLab не отдал полный патч файла {}. Проверьте запрос на сервере.",
    "GitLab 文件 {} 补丁不完整。请检查服务器。",
    "GitLab-Patch für {} unvollständig. Server prüfen.",
    "Patch GitLab incomplet pour {}. Vérifiez le serveur.",
    "رقعة GitLab للملف {} ناقصة. تحقق من الخادم.",
    "Parche GitLab incompleto para {}. Verifica el servidor.",
];
pub(crate) const NO_PATCH: [&str; 7] = [
    "No text patch. Check the server.",
    "Нет текстового патча. Проверьте файл на сервере.",
    "无文本补丁。请查看服务器。",
    "Kein Textpatch. Server prüfen.",
    "Aucun patch texte. Vérifiez le serveur.",
    "لا رقعة نصية. تحقق من الخادم.",
    "Sin parche de texto. Verifica el servidor.",
];
pub(crate) const PATCH_LIMIT: [&str; 7] = [
    "Patch exceeds 16 MiB",
    "Патч больше 16 МиБ",
    "补丁超过 16 MiB",
    "Patch über 16 MiB",
    "Patch supérieur à 16 Mio",
    "الرقعة أكبر من 16 MiB",
    "Parche de más de 16 MiB",
];
pub(crate) const REVIEW_STALE: [&str; 7] = [
    "Changes updated. Reopen the review and check the line.",
    "Изменения обновились. Откройте ревью заново и проверьте строку.",
    "内容已更新。请重新打开评审并检查行。",
    "Änderungen aktualisiert. Review erneut öffnen und Zeile prüfen.",
    "Modifications mises à jour. Rouvrez la revue et vérifiez la ligne.",
    "تغير المحتوى. افتح المراجعة وتحقق من السطر.",
    "Cambios actualizados. Abre la revisión y verifica la línea.",
];
pub(crate) const PATCH_STALE: [&str; 7] = [
    "No current patch. Refresh the request and retry.",
    "Нет актуальной версии патча. Повторите после обновления запроса.",
    "无当前补丁。请刷新请求后重试。",
    "Kein aktueller Patch. Anfrage aktualisieren.",
    "Patch absent. Actualisez la demande.",
    "لا رقعة حالية. حدث الطلب.",
    "Falta el parche. Actualiza la solicitud.",
];
pub(crate) const COMMENT_PARAMS: [&str; 7] = [
    "Check comment parameters",
    "Проверьте параметры комментария",
    "检查评论参数",
    "Kommentarparameter prüfen",
    "Vérifiez les paramètres du commentaire",
    "تحقق من بيانات التعليق",
    "Verifica parámetros del comentario",
];
pub(crate) const COMMENT_FIELDS: [&str; 7] = [
    "Check path, line, side and comment up to 64 KiB",
    "Проверьте путь, строку, сторону и текст комментария до 64 КиБ",
    "检查路径、行、侧和评论（最多 64 KiB）",
    "Pfad, Zeile, Seite und Kommentar bis 64 KiB prüfen",
    "Vérifiez chemin, ligne, côté et commentaire de 64 Kio max",
    "تحقق من المسار والسطر والجانب والتعليق حتى 64 KiB",
    "Verifica ruta, línea, lado y comentario de hasta 64 KiB",
];
pub(crate) const NO_DISCUSSIONS: [&str; 7] = [
    "Discussions unavailable",
    "Недоступны обсуждения",
    "讨论不可用",
    "Diskussionen nicht verfügbar",
    "Discussions indisponibles",
    "النقاشات غير متاحة",
    "Debates no disponibles",
];
pub(crate) const NO_REVIEW_COMMENTS: [&str; 7] = [
    "Review comments unavailable",
    "Недоступны комментарии ревью",
    "评审评论不可用",
    "Kommentare nicht verfügbar",
    "Commentaires indisponibles",
    "تعليقات المراجعة غير متاحة",
    "Comentarios no disponibles",
];
pub(crate) const AUTH_CHANGED: [&str; 7] = [
    "Settings changed. Restart sign-in.",
    "Настройки изменились. Начните вход заново",
    "设置已更改。请重新登录。",
    "Einstellungen geändert. Neu anmelden.",
    "Réglages modifiés. Reconnectez-vous.",
    "تغيرت الإعدادات. أعد الدخول.",
    "Cambiaron los ajustes. Vuelve a entrar.",
];
pub(crate) const LOGOUT_FIRST: [&str; 7] = [
    "Sign out before changing servers",
    "Перед сменой сервера завершите текущий сеанс",
    "切换服务器前请先退出登录",
    "Vor Serverwechsel abmelden",
    "Déconnectez-vous avant de changer de serveur",
    "سجل الخروج قبل تغيير الخادم",
    "Cierra sesión antes de cambiar de servidor",
];
pub(crate) const AUTH_CANCEL: [&str; 7] = [
    "Sign-in cancelled",
    "Вход отменён",
    "登录已取消",
    "Anmeldung abgebrochen",
    "Connexion annulée",
    "ألغي الدخول",
    "Acceso cancelado",
];
pub(crate) const USER_DENIED: [&str; 7] = [
    "User declined sign-in",
    "Пользователь отклонил вход",
    "用户拒绝登录",
    "Nutzer lehnte Anmeldung ab",
    "Connexion refusée par l’utilisateur",
    "رفض المستخدم الدخول",
    "El usuario rechazó el acceso",
];
pub(crate) const SERVER_DENIED: [&str; 7] = [
    "Server rejected sign-in",
    "Сервер отклонил вход",
    "服务器拒绝登录",
    "Server lehnte Anmeldung ab",
    "Connexion refusée par le serveur",
    "رفض الخادم الدخول",
    "El servidor rechazó el acceso",
];
pub(crate) const AUTH_TIMEOUT: [&str; 7] = [
    "Sign-in timed out",
    "Истекло время авторизации",
    "登录超时",
    "Zeitüberschreitung bei Anmeldung",
    "Délai de connexion dépassé",
    "انتهت مهلة الدخول",
    "Se agotó el tiempo de acceso",
];
pub(crate) const AUTH_RESPONSE: [&str; 7] = [
    "Invalid OAuth response",
    "Некорректный ответ OAuth",
    "OAuth 响应无效",
    "Ungültige OAuth-Antwort",
    "Réponse OAuth invalide",
    "رد OAuth غير صالح",
    "Respuesta OAuth no válida",
];
pub(crate) const CODE_EXPIRED: [&str; 7] = [
    "Code expired. Restart sign-in.",
    "Код истёк. Начните вход заново",
    "验证码已过期。请重新登录。",
    "Code abgelaufen. Neu anmelden.",
    "Code expiré. Reconnectez-vous.",
    "انتهت صلاحية الرمز. أعد الدخول.",
    "Código caducado. Vuelve a entrar.",
];
pub(crate) const DENIED: [&str; 7] = [
    "Access denied",
    "Доступ отклонён",
    "访问被拒绝",
    "Zugriff verweigert",
    "Accès refusé",
    "رفض الوصول",
    "Acceso denegado",
];
pub(crate) const TOKEN_EXPIRED: [&str; 7] = [
    "Code expired. Sign in again.",
    "Код истёк. Повторите вход",
    "验证码已过期。请重新登录。",
    "Code abgelaufen. Neu anmelden.",
    "Code expiré. Reconnectez-vous.",
    "انتهت صلاحية الرمز. أعد الدخول.",
    "Código caducado. Vuelve a entrar.",
];
pub(crate) const GITHUB_DENIED: [&str; 7] = [
    "GitHub did not confirm sign-in",
    "GitHub не подтвердил вход",
    "GitHub 未确认登录",
    "GitHub hat Anmeldung nicht bestätigt",
    "Connexion non confirmée par GitHub",
    "لم يؤكد GitHub الدخول",
    "GitHub no confirmó el acceso",
];
pub(crate) const SET_CLIENT_ID: [&str; 7] = [
    "Set Client ID in connection settings. Redirect URI {}",
    "Укажите Client ID в настройках подключения. Redirect URI {}",
    "在连接设置中填写 Client ID。回调地址 {}",
    "Client ID in Verbindungseinstellungen angeben. Redirect URI {}",
    "Indiquez le Client ID dans les réglages. Redirect URI {}",
    "حدد Client ID في إعدادات الاتصال. عنوان التحويل {}",
    "Indica Client ID en la conexión. Redirect URI {}",
];
pub(crate) const ENABLE_DEVICE: [&str; 7] = [
    "Enable Device Flow in the GitHub app",
    "Включите Device Flow в приложении GitHub",
    "请在 GitHub 应用中启用 Device Flow",
    "Device Flow in der GitHub-App aktivieren",
    "Activez Device Flow dans GitHub",
    "فعل Device Flow في تطبيق GitHub",
    "Activa Device Flow en GitHub",
];
pub(crate) const NO_CODE: [&str; 7] = [
    "Missing verification code",
    "Нет кода подтверждения",
    "缺少验证码",
    "Bestätigungscode fehlt",
    "Code de vérification absent",
    "رمز التحقق مفقود",
    "Falta código de verificación",
];
pub(crate) const DEVICE_CODE: [&str; 7] = [
    "GitHub code: {}  {}",
    "Код GitHub: {}  {}",
    "GitHub 验证码: {}  {}",
    "GitHub-Code: {}  {}",
    "Code GitHub: {}  {}",
    "رمز GitHub: {}  {}",
    "Código de GitHub: {}  {}",
];
pub(crate) const START_GITHUB: [&str; 7] = [
    "Start GitHub sign-in first",
    "Сначала начните вход GitHub",
    "请先启动 GitHub 登录",
    "Zuerst GitHub-Anmeldung starten",
    "Lancez la connexion GitHub",
    "ابدأ دخول GitHub أولا",
    "Inicia el acceso a GitHub",
];
pub(crate) const PORT_BUSY: [&str; 7] = [
    "Local OAuth port 48127 is busy",
    "Локальный порт OAuth 48127 занят",
    "本地 OAuth 端口 48127 已占用",
    "Lokaler OAuth-Port 48127 belegt",
    "Port OAuth local 48127 occupé",
    "منفذ OAuth المحلي 48127 مشغول",
    "Puerto OAuth local 48127 ocupado",
];
pub(crate) const BROWSER_ERROR: [&str; 7] = [
    "Cannot open browser",
    "Не удалось открыть браузер",
    "无法打开浏览器",
    "Browser kann nicht starten",
    "Impossible d’ouvrir le navigateur",
    "تعذر فتح المتصفح",
    "No se pudo abrir el navegador",
];
pub(crate) const NO_PROFILE: [&str; 7] = [
    "Profile unavailable",
    "Недоступен профиль",
    "配置不可用",
    "Profil nicht verfügbar",
    "Profil indisponible",
    "الملف غير متاح",
    "Perfil no disponible",
];
pub(crate) const HTTPS_REQUIRED: [&str; 7] = [
    "Enter the HTTPS server URL",
    "Укажите HTTPS-адрес сервера",
    "输入 HTTPS 服务器地址",
    "HTTPS-Serveradresse eingeben",
    "Indiquez le serveur HTTPS",
    "أدخل عنوان خادم HTTPS",
    "Indica URL HTTPS del servidor",
];
pub(crate) const CLEAN_URL: [&str; 7] = [
    "Use HTTPS without credentials or parameters",
    "Нужен адрес HTTPS без данных входа и параметров",
    "使用不含凭据或参数的 HTTPS 地址",
    "HTTPS ohne Zugangsdaten oder Parameter",
    "HTTPS sans identifiants ni paramètres",
    "استخدم HTTPS دون بيانات دخول أو معاملات",
    "Usa HTTPS sin credenciales ni parámetros",
];
pub(crate) const PROFILE_INVALID: [&str; 7] = [
    "Cannot read server profile",
    "Не удалось прочитать профиль сервера",
    "无法读取服务器配置",
    "Serverprofil unlesbar",
    "Profil serveur illisible",
    "تعذرت قراءة ملف الخادم",
    "No se pudo leer el perfil del servidor",
];
pub(crate) const MANAGED: [&str; 7] = [
    "Server set by environment variables",
    "Сервер задан через переменные окружения",
    "环境变量已设置服务器",
    "Server aus Umgebungsvariablen",
    "Serveur défini par variables d’environnement",
    "حدد الخادم عبر متغيرات البيئة",
    "Servidor definido por variables de entorno",
];
pub(crate) const RESTORED: [&str; 7] = [
    "Default settings restored",
    "Восстановлены настройки поставки",
    "已恢复默认设置",
    "Standardeinstellungen wiederhergestellt",
    "Réglages par défaut restaurés",
    "استعيدت الإعدادات الافتراضية",
    "Ajustes predeterminados restaurados",
];
pub(crate) const PUBLIC_ID: [&str; 7] = [
    "Enter the public Client ID",
    "Укажите открытый Client ID приложения",
    "输入公开 Client ID",
    "Öffentliche Client ID eingeben",
    "Indiquez le Client ID public",
    "أدخل Client ID العام",
    "Indica el Client ID público",
];
pub(crate) const NO_CONFIG: [&str; 7] = [
    "Settings directory unavailable",
    "Нет папки настроек",
    "设置目录不可用",
    "Einstellungsordner fehlt",
    "Dossier de réglages absent",
    "مجلد الإعدادات غير متاح",
    "Falta carpeta de ajustes",
];
pub(crate) const SAVED: [&str; 7] = [
    "Profile saved",
    "Профиль сохранён",
    "已保存配置",
    "Profil gespeichert",
    "Profil enregistré",
    "تم حفظ الملف",
    "Perfil guardado",
];
pub(crate) const SESSION_LOCK: [&str; 7] = ["Session blocked until restart. Remove the OS vault entry and revoke provider access.", "Сеанс заблокирован до перезапуска. Удалите запись в хранилище ОС и отзовите доступ у провайдера.", "会话已锁定至重启。请删除系统凭据并在服务商撤销访问。", "Sitzung bis Neustart gesperrt. Systemeintrag löschen und Zugriff beim Anbieter widerrufen.", "Session bloquée jusqu’au redémarrage. Retirez le secret du système et révoquez l’accès chez le fournisseur.", "حظرت الجلسة حتى إعادة التشغيل. احذف السجل من مخزن النظام وألغ الوصول لدى المزود.", "Sesión bloqueada hasta reiniciar. Borra la credencial del sistema y revoca el acceso en el proveedor."];
pub(crate) const SESSION_REMOVED: [&str; 7] = [
    "Session removed on this device. Revoke access in server settings.",
    "Сеанс удалён на этом устройстве. Для отзыва разрешения используйте настройки сервера.",
    "已移除此设备上的会话。请在服务器设置中撤销访问。",
    "Lokale Sitzung entfernt. Zugriff am Server widerrufen.",
    "Session locale supprimée. Révoquez l’accès sur le serveur.",
    "حذفت الجلسة من الجهاز. ألغ الوصول في إعدادات الخادم.",
    "Sesión local eliminada. Revoca el acceso en el servidor.",
];
pub(crate) const AUTH_RETRY: [&str; 7] = [
    "Server did not confirm sign-in. Sign in again.",
    "Сервер не подтвердил вход. Повторите авторизацию.",
    "服务器未确认登录。请重新登录。",
    "Anmeldung unbestätigt. Neu anmelden.",
    "Connexion non confirmée. Reconnectez-vous.",
    "لم يؤكد الخادم الدخول. أعد الدخول.",
    "Acceso sin confirmar. Vuelve a entrar.",
];
pub(crate) const VAULT_SAVED: [&str; 7] = [
    "Signed in. Saved in OS vault.",
    "Вход выполнен. Данные сохранены в хранилище ОС.",
    "登录成功。已保存到系统凭据库。",
    "Angemeldet. Im System gespeichert.",
    "Connecté. Enregistré dans le coffre système.",
    "تم الدخول والحفظ في مخزن النظام.",
    "Sesión iniciada. Guardada en el sistema.",
];
pub(crate) const VAULT_UNAVAILABLE: [&str; 7] = [
    "OS vault unavailable. Signed in until EGit closes.",
    "Хранилище ОС недоступно. Вход только до закрытия EGit.",
    "系统凭据库不可用。关闭 EGit 后登录失效。",
    "Systemspeicher nicht verfügbar. Anmeldung nur bis EGit schließt.",
    "Coffre indisponible. Connecté jusqu’à la fermeture d’EGit.",
    "مخزن النظام غير متاح. تنتهي الجلسة بإغلاق EGit.",
    "Almacén no disponible. Sesión válida hasta cerrar EGit.",
];
pub(crate) const SESSION_MEMORY: [&str; 7] = [
    "Signed in until EGit closes",
    "Вход выполнен до завершения приложения",
    "登录仅在 EGit 关闭前有效",
    "Angemeldet bis EGit schließt",
    "Connecté jusqu’à la fermeture",
    "الجلسة حتى إغلاق EGit",
    "Sesión válida hasta cerrar EGit",
];
pub(crate) const SESSION_EXPIRED: [&str; 7] = [
    "Session expired. Sign in again.",
    "Сеанс истёк. Войдите заново",
    "会话已过期。请重新登录。",
    "Sitzung abgelaufen. Neu anmelden.",
    "Session expirée. Reconnectez-vous.",
    "انتهت الجلسة. أعد الدخول.",
    "Sesión caducada. Vuelve a entrar.",
];
pub(crate) const REFRESH_SAVE: [&str; 7] = [
    "Cannot save refreshed session in OS vault",
    "Не удалось сохранить обновлённый сеанс в хранилище ОС",
    "无法在系统凭据库保存更新后的会话",
    "Erneuerte Sitzung nicht im System gespeichert",
    "Impossible de stocker la session renouvelée",
    "تعذر حفظ الجلسة المحدثة في مخزن النظام",
    "No se pudo guardar la sesión renovada en el sistema",
];
pub(crate) const CALLBACK_RECEIVED: [&str; 7] = [
    "Authorization response received. Return to EGit.",
    "Ответ получен. Вернитесь в EGit.",
    "已收到授权响应。请返回 EGit。",
    "Antwort empfangen. Zurück zu EGit.",
    "Réponse reçue. Revenez dans EGit.",
    "تم استلام الرد. ارجع إلى EGit.",
    "Respuesta recibida. Vuelve a EGit.",
];
pub(crate) const CALLBACK_INVALID: [&str; 7] = [
    "Invalid callback.",
    "Некорректный ответ авторизации.",
    "回调无效。",
    "Ungültiger Rückruf.",
    "Réponse invalide.",
    "رد غير صالح.",
    "Respuesta no válida.",
];
