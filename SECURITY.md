[English](#english) | [Русский](#russian)

<a id="english"></a>

# EGit security

## Report a vulnerability

Use the repository's private vulnerability reporting channel if available. Otherwise, ask a maintainer for a private contact without disclosing technical details. Keep reproduction material, personal information and private project details out of public issues.

In the private report, include the EGit version or SHA, OS, Git version, interface, expected and actual behavior, a minimal reproduction with synthetic data and the impact. Remove private URLs, author names, tokens, cookies, OAuth codes and repository contents from attachments. Revoke any exposed credential at the provider.

EGit is in preview. Response times, patch schedules and supported release branches have yet to be established.

## Trust boundaries

- Open trusted repositories. Git can execute configured hooks, filters, external programs and credential helpers. Checking nested project status runs Git inside each discovered worktree.
- Before a write, verify host, namespace, branch, visibility and SHA. Check the permissions requested by the client. Where possible, grant the minimum required. Builds may contain public OAuth client IDs. Keep application secrets, signing keys and user tokens out of source control.
- Git transport and REST API credentials are separate. To disconnect fully, revoke the provider grant or token and check the Git credential configuration.
- Review staged content and destination before enabling AI. A patch can contain sensitive data.
- Automated Windows and Linux previews are unsigned. Check the official [release page](https://github.com/LunevNF/EGit/releases) and compare checksums. A checksum alone cannot verify the publisher. Stop installation on a mismatch.

<a id="russian"></a>

# Безопасность EGit

## Сообщить о проблеме

Воспользуйтесь приватным каналом сообщения об уязвимости на странице проекта, если он доступен. Если такого канала нет, запросите у сопровождающего приватный контакт без технических подробностей. В открытом issue не размещайте доказательство эксплуатации, персональные данные и сведения о закрытых проектах.

Для приватного отчёта достаточно версии или SHA EGit, ОС, версии Git, типа оболочки, ожидаемого и наблюдаемого поведения, минимальных шагов на искусственных данных и описания последствий. Удалите из вложений URL частных серверов, имена авторов, токены, cookie, OAuth-коды и содержимое рабочих репозиториев. Если ключ уже раскрыт, отзовите его у провайдера.

Клиент находится на этапе предварительных сборок. График исправлений, сроки ответа и перечень поддерживаемых релизных веток пока не установлены.

## Границы доверия

- Открывайте доверенные репозитории. Git может выполнять настроенные hooks, фильтры, внешние программы и помощники входа. Проверка статуса вложенных проектов запускает Git в найденных рабочих копиях.
- Проверяйте хост, пространство имён, ветку, видимость и SHA перед записью. Проверяйте права, запрашиваемые приложением. Если сервер позволяет, предоставляйте минимально необходимый доступ. Идентификатор публичного OAuth-клиента допускается в сборке. Секрет приложения, ключи подписи и пользовательские токены храните вне исходников.
- Транспорт Git и доступ к API настраиваются отдельно. Для полного отключения отзовите разрешение OAuth или токен на сервере и проверьте настройки Git.
- Используйте ИИ только после проверки содержимого индекса и адреса получателя. В патч могут попасть конфиденциальные данные.
- Автоматические предварительные сборки Windows и Linux не подписаны. Сверяйте источник загрузки с [официальной страницей выпусков](https://github.com/LunevNF/EGit/releases) и сравнивайте контрольные суммы. Контрольная сумма сама по себе не подтверждает издателя. При расхождении остановите установку.
