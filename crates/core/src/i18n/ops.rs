pub(crate) const REMOTE_URL: [&str; 7] = [
    "Use HTTPS without a password or token, SSH, git@host:path or an absolute local repository path",
    "Укажите HTTPS без пароля и токена, SSH, git@host:path или абсолютный путь к локальному репозиторию",
    "使用不含密码或令牌的 HTTPS、SSH、git@host:path 或本地仓库绝对路径",
    "HTTPS ohne Passwort oder Token, SSH, git@host:path oder absoluten lokalen Repository-Pfad verwenden",
    "Utilisez HTTPS sans mot de passe ni jeton, SSH, git@host:path ou un chemin absolu de dépôt local",
    "استخدم HTTPS دون كلمة مرور أو رمز أو SSH أو git@host:path أو مسار مستودع محلي مطلق",
    "Usa HTTPS sin contraseña ni token, SSH, git@host:path o la ruta absoluta de un repositorio local",
];

pub(crate) const DESTINATION: [&str; 7] = [
    "Choose a destination folder",
    "Укажите целевую папку",
    "选择目标文件夹",
    "Zielordner wählen",
    "Choisissez le dossier cible",
    "اختر مجلد الوجهة",
    "Elige una carpeta de destino",
];

pub(crate) const PATH_UNAVAILABLE: [&str; 7] = [
    "Folder path unavailable",
    "Недоступен путь к папке",
    "文件夹路径不可用",
    "Ordnerpfad nicht verfügbar",
    "Chemin du dossier indisponible",
    "مسار المجلد غير متاح",
    "Ruta de carpeta no disponible",
];

pub(crate) const INVALID_PATH: [&str; 7] = [
    "Invalid path",
    "Неверный путь",
    "路径无效",
    "Ungültiger Pfad",
    "Chemin incorrect",
    "مسار غير صالح",
    "Ruta no válida",
];

pub(crate) const INVALID_REF: [&str; 7] = [
    "Invalid branch or tag name",
    "Некорректное имя ветки или тега",
    "分支名或标签名无效",
    "Ungültiger Branch- oder Tagname",
    "Nom de branche ou de tag incorrect",
    "اسم فرع أو وسم غير صالح",
    "Nombre de rama o etiqueta no válido",
];

pub(crate) const LOCAL_REF: [&str; 7] = [
    "Local branch {} required",
    "Нужна локальная ветка {}",
    "需要本地分支 {}",
    "Lokaler Branch {} erforderlich",
    "Branche locale {} requise",
    "يلزم الفرع المحلي {}",
    "Se requiere la rama local {}",
];

pub(crate) const CLEAN_FIRST: [&str; 7] = [
    "Commit or stash your changes first",
    "Сначала зафиксируйте изменения или уберите их в stash",
    "请先提交或贮藏更改",
    "Änderungen zuerst committen oder zurücklegen",
    "Validez ou remisez d’abord vos changements",
    "ثبّت التغييرات أو خزّنها مؤقتا أولا",
    "Confirma o guarda los cambios en stash primero",
];

pub(crate) const CHECK_FILE: [&str; 7] = [
    "Could not check {}: {}",
    "Не удалось проверить {}: {}",
    "无法检查 {}：{}",
    "Prüfung von {} fehlgeschlagen: {}",
    "Vérification de {} impossible : {}",
    "تعذر فحص {}: {}",
    "No se pudo verificar {}: {}",
];

pub(crate) const LOCAL_COLLISION: [&str; 7] = [
    "New path {} conflicts with local data. Save it elsewhere first.",
    "Новый путь {} пересекается с локальными данными. Сначала сохраните их в другом месте.",
    "新路径 {} 与本地数据冲突。请先另存数据。",
    "Neuer Pfad {} kollidiert mit lokalen Daten. Diese zuerst anderweitig sichern.",
    "Le nouveau chemin {} entre en conflit avec des données locales. Sauvegardez-les ailleurs.",
    "المسار الجديد {} يتعارض مع بيانات محلية. احفظها أولا في مكان آخر.",
    "La ruta nueva {} entra en conflicto con datos locales. Guárdalos antes en otro lugar.",
];

pub(crate) const TRACKING_CHANGED: [&str; 7] = [
    "Upstream changed. Refresh the project.",
    "Отслеживаемая ветка изменилась. Обновите проект.",
    "上游分支已更改。请刷新项目。",
    "Upstream geändert. Projekt aktualisieren.",
    "Branche suivie modifiée. Actualisez le projet.",
    "تغير الفرع المتتبع. حدّث المشروع.",
    "Cambió la rama seguida. Actualiza el proyecto.",
];

pub(crate) const FETCH_MISMATCH: [&str; 7] = [
    "Fetched branch differs from upstream. Check branch settings.",
    "Полученная ветка не совпадает с отслеживаемой. Проверьте настройки ветки.",
    "获取的分支与上游不同。请检查分支设置。",
    "Abgerufener Branch weicht vom Upstream ab. Einstellungen prüfen.",
    "La branche récupérée diffère de la branche suivie. Vérifiez les paramètres.",
    "الفرع المجلوب يختلف عن المتتبع. تحقق من الإعدادات.",
    "La rama obtenida difiere de la seguida. Revisa los ajustes.",
];

pub(crate) const SELECT_BRANCH: [&str; 7] = [
    "Select a local branch",
    "Выберите локальную ветку",
    "选择本地分支",
    "Lokalen Branch auswählen",
    "Sélectionnez une branche locale",
    "اختر فرعا محليا",
    "Elige una rama local",
];

pub(crate) const CHECK_UPSTREAM: [&str; 7] = [
    "Check the upstream branch and confirm there are commits.",
    "Проверьте отслеживаемую ветку и наличие коммитов.",
    "请检查上游分支并确认存在提交。",
    "Upstream und vorhandene Commits prüfen.",
    "Vérifiez la branche suivie et la présence de commits.",
    "تحقق من الفرع المتتبع ووجود تثبيتات.",
    "Revisa la rama seguida y comprueba que haya commits.",
];

pub(crate) const CHECK_DEST: [&str; 7] = [
    "Check the destination branch",
    "Проверьте ветку назначения",
    "检查目标分支",
    "Zielbranch prüfen",
    "Vérifiez la branche cible",
    "تحقق من الفرع الهدف",
    "Verifica la rama de destino",
];

pub(crate) const CHECK_PUSH: [&str; 7] = [
    "Check push destination {} and refresh the project.",
    "Проверьте назначение отправки {} и обновите проект.",
    "请检查推送目标 {} 并刷新项目。",
    "Push-Ziel {} prüfen und Projekt aktualisieren.",
    "Vérifiez la destination {} et actualisez le projet.",
    "تحقق من وجهة الدفع {} وحدّث المشروع.",
    "Revisa el destino del envío {} y actualiza el proyecto.",
];

pub(crate) const NO_UPSTREAM: [&str; 7] = [
    "Upstream missing. Check branch settings.",
    "Отслеживаемая ветка отсутствует. Проверьте настройки ветки.",
    "上游分支不存在。请检查分支设置。",
    "Upstream fehlt. Branch-Einstellungen prüfen.",
    "Branche suivie absente. Vérifiez les paramètres.",
    "الفرع المتتبع غير موجود. تحقق من الإعدادات.",
    "Falta la rama seguida. Revisa la configuración.",
];

pub(crate) const ONE_URL: [&str; 7] = [
    "Push requires a single server URL.",
    "Для отправки нужен один адрес сервера.",
    "推送需要唯一服务器地址。",
    "Push erfordert genau eine Serveradresse.",
    "L’envoi nécessite une seule URL de serveur.",
    "يلزم عنوان خادم واحد للدفع.",
    "El envío requiere una sola URL de servidor.",
];

pub(crate) const TAG_EXISTS: [&str; 7] = [
    "Tag {} already exists",
    "Тег {} уже существует",
    "标签 {} 已存在",
    "Tag {} existiert bereits",
    "Le tag {} existe déjà",
    "الوسم {} موجود بالفعل",
    "La etiqueta {} ya existe",
];

pub(crate) const FLOW_BRANCH: [&str; 7] = [
    "Select feature, release or hotfix",
    "Выберите feature, release или hotfix",
    "选择 feature、release 或 hotfix",
    "Feature, Release oder Hotfix wählen",
    "Choisissez feature, release ou hotfix",
    "اختر feature أو release أو hotfix",
    "Elige feature, release o hotfix",
];

pub(crate) const TAG_FAILED: [&str; 7] = [
    "Merged into main but failed to create tag {}: {}",
    "Слияние с main выполнено, тег {} не создан: {}",
    "已合入 main，但未能创建标签 {}：{}",
    "In main integriert, Tag {} nicht erstellt: {}",
    "Fusion dans main effectuée, création du tag {} impossible : {}",
    "تم الدمج في main وتعذر إنشاء الوسم {}: {}",
    "Fusionado en main, pero no se creó la etiqueta {}: {}",
];

pub(crate) const MERGED_MAIN: [&str; 7] = [
    "Merged {} into main and created tag {}. ",
    "Ветка {} влита в main, создан тег {}. ",
    "已将 {} 合入 main 并创建标签 {}。",
    "{} in main integriert und Tag {} erstellt. ",
    "Fusion de {} dans main et création du tag {}. ",
    "تم دمج {} في main وإنشاء الوسم {}. ",
    "Se fusionó {} en main y se creó la etiqueta {}. ",
];

pub(crate) const MERGED_DEVELOP: [&str; 7] = [
    "{}Merged {} into develop. Kept branch {}.",
    "{}Ветка {} влита в develop. Ветка {} сохранена.",
    "{}已将 {} 合入 develop。已保留分支 {}。",
    "{}{} in develop integriert. Branch {} bleibt erhalten.",
    "{}Fusion de {} dans develop. Branche {} conservée.",
    "{}تم دمج {} في develop. تم الاحتفاظ بالفرع {}.",
    "{}Se fusionó {} en develop. Se conservó la rama {}.",
];

pub(crate) const NO_SEQUENCE: [&str; 7] = [
    "No merge, cherry-pick or revert in progress",
    "Нет незавершённых merge, cherry-pick или revert",
    "没有进行中的 merge、cherry-pick 或 revert",
    "Kein Merge, Cherry-Pick oder Revert aktiv",
    "Aucune fusion, cherry-pick ou annulation en cours",
    "لا توجد عملية merge أو cherry-pick أو revert جارية",
    "No hay merge, cherry-pick ni revert en curso",
];

pub(crate) const HTTPS_REQUIRED: [&str; 7] = [
    "HTTPS URL required",
    "Нужен адрес HTTPS",
    "需要 HTTPS 地址",
    "HTTPS-URL erforderlich",
    "URL HTTPS requise",
    "يلزم عنوان HTTPS",
    "Se requiere URL HTTPS",
];

pub(crate) const NO_ORIGIN: [&str; 7] = [
    "No network origin",
    "Нет сетевого origin",
    "无网络 origin",
    "Kein Netzwerk-origin",
    "Aucun origin réseau",
    "لا يوجد origin شبكي",
    "Sin origin de red",
];

pub(crate) const DIFFERENT_BASE: [&str; 7] = [
    "Choose a different base branch",
    "Выберите другую базовую ветку",
    "选择其他基准分支",
    "Anderen Basisbranch wählen",
    "Choisissez une autre branche de base",
    "اختر فرعا أساسيا آخر",
    "Elige otra rama base",
];

pub(crate) const ABSOLUTE_NEW_FOLDER: [&str; 7] = [
    "Enter an absolute path for a new folder under an existing directory",
    "Укажите абсолютный путь к новой папке внутри существующего каталога",
    "输入现有目录下新文件夹的绝对路径",
    "Absoluten Pfad für neuen Ordner in bestehendem Verzeichnis angeben",
    "Indiquez le chemin absolu d’un nouveau dossier dans un répertoire existant",
    "أدخل مسارا مطلقا لمجلد جديد ضمن دليل موجود",
    "Indica una ruta absoluta a una carpeta nueva en un directorio existente",
];

pub(crate) const NAME_EMAIL: [&str; 7] = [
    "Enter Name <email>",
    "Введите Имя <email>",
    "输入姓名 <邮箱>",
    "Name <E-Mail> eingeben",
    "Saisissez Nom <e-mail>",
    "أدخل الاسم <البريد>",
    "Introduce Nombre <correo>",
];

pub(crate) const INVALID_IDENTITY: [&str; 7] = [
    "Check name and email address",
    "Проверьте имя и почту",
    "检查姓名和邮箱",
    "Namen und E-Mail prüfen",
    "Vérifiez le nom et l’adresse e-mail",
    "تحقق من الاسم والبريد",
    "Revisa el nombre y el correo",
];

pub(crate) const EMAIL_FAILED: [&str; 7] = [
    "Name saved but email not saved. {}",
    "Имя сохранено, адрес не записан. {}",
    "姓名已保存，邮箱未保存。{}",
    "Name gespeichert, E-Mail nicht gespeichert. {}",
    "Nom enregistré, e-mail non enregistré. {}",
    "حُفظ الاسم دون البريد. {}",
    "Nombre guardado, correo sin guardar. {}",
];

pub(crate) const ONE_SHA: [&str; 7] = [
    "Enter the SHA of one commit",
    "Укажите SHA одного коммита",
    "请输入单个提交的 SHA",
    "SHA eines einzelnen Commits angeben",
    "Indiquez le SHA d’un seul commit",
    "أدخل SHA لتثبيت واحد",
    "Indica el SHA de un solo commit",
];

pub(crate) const UNKNOWN_OP: [&str; 7] = [
    "Unknown Git operation",
    "Неизвестная операция Git",
    "未知 Git 操作",
    "Unbekannter Git-Vorgang",
    "Opération Git inconnue",
    "عملية Git غير معروفة",
    "Operación de Git desconocida",
];

pub(crate) const BRANCH_SHA: [&str; 7] = [
    "Target branch and SHA required",
    "Нужны целевая ветка и SHA",
    "需要目标分支和 SHA",
    "Zielbranch und SHA erforderlich",
    "Branche cible et SHA requis",
    "يلزم الفرع الهدف وSHA",
    "Se requieren rama de destino y SHA",
];

pub(crate) const FULL_SHA: [&str; 7] = [
    "Full SHA required",
    "Нужен полный SHA",
    "需要完整 SHA",
    "Vollständiger SHA erforderlich",
    "SHA complet requis",
    "يلزم SHA كامل",
    "Se requiere SHA completo",
];

pub(crate) const UTF8_PATH: [&str; 7] = [
    "UTF-8 path unavailable",
    "Недоступен путь UTF-8",
    "UTF-8 路径不可用",
    "UTF-8-Pfad nicht verfügbar",
    "Chemin UTF-8 indisponible",
    "مسار UTF-8 غير متاح",
    "Ruta UTF-8 no disponible",
];

pub(crate) const PRESERVED: [&str; 7] = [
    "{}\nWorking copy kept in {}. {}",
    "{}\nРабочая копия сохранена в {}. {}",
    "{}\n工作副本保留在 {}。{}",
    "{}\nArbeitskopie in {} erhalten. {}",
    "{}\nCopie de travail conservée dans {}. {}",
    "{}\nحُفظت نسخة العمل في {}. {}",
    "{}\nCopia de trabajo conservada en {}. {}",
];

pub(crate) const PICKED: [&str; 7] = [
    "Commit applied to {}",
    "Коммит перенесён в {}",
    "提交已应用到 {}",
    "Commit auf {} angewendet",
    "Commit appliqué à {}",
    "طُبّق التثبيت على {}",
    "Commit aplicado a {}",
];

pub(crate) const NO_COMMIT: [&str; 7] = [
    "No commit for {}. Check the branch or fetch updates.",
    "Нет коммита для {}. Проверьте ветку или выполните Fetch.",
    "找不到 {} 的提交。请检查分支或获取更新。",
    "Kein Commit für {}. Branch prüfen oder abrufen.",
    "Aucun commit pour {}. Vérifiez la branche ou récupérez les mises à jour.",
    "لا يوجد تثبيت لـ {}. تحقق من الفرع أو اجلب التحديثات.",
    "No hay commit para {}. Revisa la rama u obtén actualizaciones.",
];

pub(crate) const PREVIEW_BRANCHES: [&str; 7] = [
    "Choose two branches to check",
    "Укажите две ветки для проверки",
    "请选择两个分支进行检查",
    "Zwei Branches zur Prüfung auswählen",
    "Choisissez deux branches à vérifier",
    "اختر فرعين للفحص",
    "Elige dos ramas para verificar",
];

pub(crate) const NO_PREVIEW: [&str; 7] = [
    "Preview unavailable. Git 2.38+ and shared history required. {}",
    "Прогноз недоступен. Нужны Git 2.38+ и общая история. {}",
    "无法预览。需要 Git 2.38+ 和共同历史。{}",
    "Vorschau nicht verfügbar. Git 2.38+ und gemeinsamer Verlauf erforderlich. {}",
    "Aperçu indisponible. Git 2.38+ et historique commun requis. {}",
    "المعاينة غير متاحة. يلزم Git 2.38+ وسجل مشترك. {}",
    "Vista previa no disponible. Se requiere Git 2.38+ e historial común. {}",
];

pub(crate) const NO_TREE: [&str; 7] = [
    "Git returned no merge result",
    "Git не вернул результат слияния",
    "Git 未返回合并结果",
    "Git lieferte kein Merge-Ergebnis",
    "Git n’a pas renvoyé de résultat de fusion",
    "لم يُرجع Git نتيجة الدمج",
    "Git no devolvió resultado de fusión",
];

pub(crate) const NO_EDIT: [&str; 7] = [
    "Rebase is not paused at edit",
    "Нет остановки rebase на команде edit",
    "变基未在 edit 处暂停",
    "Rebase nicht bei edit angehalten",
    "Le rebase n’est pas en pause sur edit",
    "لم تتوقف إعادة التأسيس عند edit",
    "Rebase no está detenido en edit",
];

pub(crate) const ALREADY_EDITED: [&str; 7] = [
    "Commit already amended. Check history before continuing.",
    "Коммит уже изменён. Проверьте историю перед продолжением",
    "提交已修改。继续前请检查历史。",
    "Commit bereits geändert. Vor dem Fortsetzen Verlauf prüfen.",
    "Commit déjà modifié. Vérifiez l’historique avant de continuer.",
    "تم تعديل التثبيت. راجع السجل قبل المتابعة.",
    "Commit ya modificado. Revisa el historial antes de continuar.",
];

pub(crate) const FINISH_REBASE: [&str; 7] = [
    "Finish the current rebase first",
    "Сначала завершите текущий rebase",
    "请先完成当前变基",
    "Laufenden Rebase zuerst abschließen",
    "Terminez d’abord le rebase en cours",
    "أكمل إعادة التأسيس الحالية أولا",
    "Finaliza primero el rebase actual",
];

pub(crate) const LOCAL_REQUIRED: [&str; 7] = [
    "Local branch required",
    "Нужна локальная ветка",
    "需要本地分支",
    "Lokaler Branch erforderlich",
    "Branche locale requise",
    "يلزم فرع محلي",
    "Se requiere rama local",
];

pub(crate) const NO_MERGE_BASE: [&str; 7] = [
    "Branches have no common ancestor",
    "У веток нет общей базы",
    "分支没有共同祖先",
    "Branches ohne gemeinsamen Vorfahren",
    "Aucun ancêtre commun aux branches",
    "لا يوجد سلف مشترك للفرعين",
    "Las ramas no tienen ancestro común",
];

pub(crate) const NO_PARENTS: [&str; 7] = [
    "Missing parent commits",
    "Отсутствуют родители",
    "缺少父提交",
    "Übergeordnete Commits fehlen",
    "Commits parents manquants",
    "التثبيتات الأصلية مفقودة",
    "Faltan commits padre",
];

pub(crate) const MERGES_IN_RANGE: [&str; 7] = [
    "Range includes a merge. Choose rebase with merges preserved.",
    "В диапазоне есть слияние. Выберите перенос с сохранением слияний",
    "范围内有合并。请选择保留合并的变基。",
    "Bereich enthält einen Merge. Rebase mit Merge-Erhalt wählen.",
    "La plage contient une fusion. Choisissez un rebase conservant les fusions.",
    "يتضمن النطاق دمجا. اختر إعادة التأسيس مع حفظ عمليات الدمج.",
    "El rango incluye una fusión. Elige rebase conservando fusiones.",
];

pub(crate) const MISSING_TITLE: [&str; 7] = [
    "Missing title",
    "Нет заголовка",
    "缺少标题",
    "Titel fehlt",
    "Titre manquant",
    "العنوان مفقود",
    "Falta el título",
];

pub(crate) const NO_REBASE_COMMITS: [&str; 7] = [
    "No commits to rebase",
    "Нет коммитов для переноса",
    "没有可变基的提交",
    "Keine Commits für Rebase",
    "Aucun commit à rebaser",
    "لا توجد تثبيتات لإعادة التأسيس",
    "Sin commits para rebase",
];

pub(crate) const INVALID_PLAN: [&str; 7] = [
    "Invalid rebase plan",
    "Неверный план rebase",
    "变基计划无效",
    "Ungültiger Rebase-Plan",
    "Plan de rebase incorrect",
    "خطة إعادة التأسيس غير صالحة",
    "Plan de rebase no válido",
];

pub(crate) const STALE_PLAN: [&str; 7] = [
    "Branch or base changed. Recreate the plan.",
    "Ветка или база изменилась. Составьте план заново",
    "分支或基准已更改。请重新创建计划。",
    "Branch oder Basis geändert. Plan neu erstellen.",
    "Branche ou base modifiée. Recréez le plan.",
    "تغير الفرع أو الأساس. أنشئ الخطة من جديد.",
    "Cambió la rama o la base. Vuelve a crear el plan.",
];

pub(crate) const EXTRA_COMMIT: [&str; 7] = [
    "Plan contains an extra or duplicate commit",
    "В плане есть лишний или повторный коммит",
    "计划包含多余或重复的提交",
    "Plan enthält zusätzlichen oder doppelten Commit",
    "Le plan contient un commit en trop ou en double",
    "تحتوي الخطة على تثبيت إضافي أو مكرر",
    "El plan incluye un commit extra o duplicado",
];

pub(crate) const NO_PREVIOUS: [&str; 7] = [
    "No previous commit to combine with",
    "Нет предыдущего коммита для объединения",
    "没有可合并的上一提交",
    "Kein vorheriger Commit zum Verbinden",
    "Aucun commit précédent à combiner",
    "لا يوجد تثبيت سابق للدمج معه",
    "No hay commit anterior para combinar",
];

pub(crate) const UNKNOWN_REBASE: [&str; 7] = [
    "Unknown rebase command",
    "Неизвестная команда rebase",
    "未知变基命令",
    "Unbekannter Rebase-Befehl",
    "Commande de rebase inconnue",
    "أمر إعادة تأسيس غير معروف",
    "Comando de rebase desconocido",
];

pub(crate) const INCOMPLETE_PLAN: [&str; 7] = [
    "Include every commit and keep at least one pick or edit.",
    "Каждый коммит нужен в плане. Оставьте хотя бы один pick или edit",
    "请列出全部提交并至少保留一个 pick 或 edit。",
    "Alle Commits aufnehmen und mindestens ein pick oder edit behalten.",
    "Incluez chaque commit et conservez au moins un pick ou edit.",
    "أدرج كل تثبيت وأبق أمرا واحدا على الأقل من pick أو edit.",
    "Incluye todos los commits y conserva al menos un pick o edit.",
];

pub(crate) const EDIT_PAUSE: [&str; 7] = [
    "Paused at edit. Amend the commit and continue rebase.",
    "Пауза edit. Измените коммит и продолжите rebase",
    "已在 edit 处暂停。修改提交后继续变基。",
    "Bei edit angehalten. Commit ändern und Rebase fortsetzen.",
    "Pause sur edit. Modifiez le commit et continuez le rebase.",
    "توقف عند edit. عدّل التثبيت وتابع إعادة التأسيس.",
    "Pausa en edit. Modifica el commit y continúa el rebase.",
];

pub(crate) const REBASED: [&str; 7] = [
    "Branch {} rebased onto {}",
    "Ветка {} перенесена на {}",
    "分支 {} 已变基到 {}",
    "Branch {} auf {} umbasiert",
    "Branche {} rebasée sur {}",
    "أعيد تأسيس الفرع {} على {}",
    "Rama {} reaplicada sobre {}",
];

pub(crate) const NO_WORKTREE: [&str; 7] = [
    "No working copy",
    "Нет рабочей копии",
    "没有工作副本",
    "Keine Arbeitskopie",
    "Aucune copie de travail",
    "لا توجد نسخة عمل",
    "Sin copia de trabajo",
];

pub(crate) const UNKNOWN_TEMPLATE: [&str; 7] = [
    "Unknown template",
    "Неизвестный шаблон",
    "未知模板",
    "Unbekannte Vorlage",
    "Modèle inconnu",
    "قالب غير معروف",
    "Plantilla desconocida",
];

pub(crate) const NO_CONFLICT: [&str; 7] = [
    "Conflict already resolved or file not found",
    "Конфликт уже разрешён или файл не найден",
    "冲突已解决或找不到文件",
    "Konflikt bereits gelöst oder Datei nicht gefunden",
    "Conflit déjà résolu ou fichier introuvable",
    "تم حل التعارض أو لم يُعثر على الملف",
    "Conflicto resuelto o archivo no encontrado",
];

pub(crate) const MANUAL_LINK: [&str; 7] = [
    "Handle symbolic links manually",
    "Ссылки требуют ручной обработки",
    "请手动处理符号链接",
    "Symbolische Links manuell bearbeiten",
    "Traitez les liens symboliques manuellement",
    "تعامل مع الروابط الرمزية يدويا",
    "Gestiona manualmente los enlaces simbólicos",
];

pub(crate) const REGULAR_ONLY: [&str; 7] = [
    "The editor supports regular files up to 2 MiB",
    "Редактор поддерживает обычные файлы до 2 МиБ",
    "编辑器支持不超过 2 MiB 的普通文件",
    "Der Editor unterstützt reguläre Dateien bis 2 MiB",
    "L’éditeur accepte les fichiers ordinaires jusqu’à 2 Mio",
    "يدعم المحرر الملفات العادية حتى 2 MiB",
    "El editor admite archivos normales de hasta 2 MiB",
];

pub(crate) const BINARY: [&str; 7] = [
    "Binary file",
    "Двоичный файл",
    "二进制文件",
    "Binärdatei",
    "Fichier binaire",
    "ملف ثنائي",
    "Archivo binario",
];

pub(crate) const MARKERS: [&str; 7] = [
    "Conflict markers remain in the file",
    "В файле остались маркеры конфликта",
    "文件仍有冲突标记",
    "Datei enthält noch Konfliktmarkierungen",
    "Le fichier contient encore des marqueurs de conflit",
    "ما زالت علامات التعارض في الملف",
    "Quedan marcadores de conflicto en el archivo",
];

pub(crate) const UTF8_TEXT: [&str; 7] = [
    "Small UTF-8 text file required",
    "Нужен небольшой текстовый файл UTF-8",
    "需要较小的 UTF-8 文本文件",
    "Kleine UTF-8-Textdatei erforderlich",
    "Petit fichier texte UTF-8 requis",
    "يلزم ملف نصي صغير بترميز UTF-8",
    "Se requiere un archivo de texto UTF-8 pequeño",
];

pub(crate) const DELETE_CONFLICT: [&str; 7] = [
    "One side deleted the file. Keep the desired version or delete it manually, then stage the resolution.",
    "Одна сторона удалила файл. Сохраните нужную версию или удалите файл вручную, затем добавьте решение в индекс.",
    "一方删除了文件。请手动保留所需版本或删除文件，然后暂存结果。",
    "Eine Seite hat die Datei gelöscht. Gewünschte Version behalten oder manuell löschen, dann Lösung vormerken.",
    "Un côté a supprimé le fichier. Conservez la bonne version ou supprimez le fichier manuellement, puis indexez le résultat.",
    "حذف أحد الطرفين الملف. احتفظ بالنسخة المطلوبة أو احذفه يدويا ثم أضف النتيجة للفهرس.",
    "Un lado eliminó el archivo. Conserva la versión deseada o elimina el archivo manualmente y añade el resultado al índice.",
];

pub(crate) const INVALID_RESOLUTION: [&str; 7] = [
    "Invalid conflict resolution format",
    "Неверный формат разрешения конфликта",
    "冲突解决格式无效",
    "Ungültiges Konfliktlösungsformat",
    "Format de résolution incorrect",
    "تنسيق حل التعارض غير صالح",
    "Formato de resolución no válido",
];

pub(crate) const STALE_CONFLICT: [&str; 7] = [
    "File changed. Reopen the conflict.",
    "Файл изменился. Откройте конфликт заново.",
    "文件已更改，请重新打开冲突。",
    "Datei geändert. Konflikt erneut öffnen.",
    "Fichier modifié. Rouvrez le conflit.",
    "تغير الملف. أعد فتح التعارض.",
    "El archivo cambió. Vuelve a abrir el conflicto.",
];

pub(crate) const RESULT_SIZE: [&str; 7] = [
    "Result exceeds 2 MiB",
    "Размер результата превышает 2 МиБ",
    "结果超过 2 MiB",
    "Ergebnis größer als 2 MiB",
    "Résultat supérieur à 2 Mio",
    "النتيجة تتجاوز 2 MiB",
    "El resultado supera los 2 MiB",
];

pub(crate) const NO_DIRECTORY: [&str; 7] = [
    "Folder unavailable",
    "Недоступная папка",
    "文件夹不可用",
    "Ordner nicht verfügbar",
    "Dossier indisponible",
    "المجلد غير متاح",
    "Carpeta no disponible",
];

pub(crate) const FILE_CHANGED: [&str; 7] = [
    "File changed",
    "Файл изменился",
    "文件已更改",
    "Datei geändert",
    "Fichier modifié",
    "تغير الملف",
    "El archivo cambió",
];

pub(crate) const NOT_STAGED: [&str; 7] = [
    "Result saved but not staged. {}",
    "Результат сохранён, индекс не обновлён. {}",
    "结果已保存但未暂存。{}",
    "Ergebnis gespeichert, Index nicht aktualisiert. {}",
    "Résultat enregistré mais non indexé. {}",
    "حُفظت النتيجة دون تحديث الفهرس. {}",
    "Resultado guardado sin actualizar el índice. {}",
];

pub(crate) const STAGED: [&str; 7] = [
    "Result staged",
    "Результат сохранён в индексе",
    "结果已暂存",
    "Ergebnis vorgemerkt",
    "Résultat indexé",
    "أضيفت النتيجة للفهرس",
    "Resultado añadido al índice",
];

pub(crate) const MERGE_FAILED: [&str; 7] = [
    "Could not merge {} into {}: {}",
    "Не удалось слить {} с {}: {}",
    "无法将 {} 合入 {}：{}",
    "{} konnte nicht in {} integriert werden: {}",
    "Fusion de {} dans {} impossible : {}",
    "تعذر دمج {} في {}: {}",
    "No se pudo fusionar {} en {}: {}",
];
