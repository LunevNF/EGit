# Release gallery

[English](#english) | [Русский](#russian)

<a id="english"></a>

## English

The gallery job serves a temporary copy of the bundled UI on loopback. Only this copy uses the synthetic Git data in demo.json. The job starts windowed Google Chrome with a temporary profile on Xvfb. It captures 28 scenes in each language, checks timestamps and image dimensions, then generates WebP previews and two 20-frame GIFs. The history tour checks pagination and searches all 625 commits. Project views require an active repository, visible navigation and dates for every row. The PR artifact is available for seven days.

Push an updated release/* branch in the official repository as LunevNF. Wait for prepare_gallery before opening the PR to main. It publishes the images and pins all media links in the release branch in one atomic push. Open the PR at the bot commit so that checks run on the final revision. If the branch changes, wait for preparation again and reopen the PR. Only the reviewed merge can publish packages. Documentation and gallery changes alone skip packaging.

To change a scene, update capture.py, the fixture and both gallery indexes under docs/media. On Ubuntu with Chrome, Xvfb, xauth, python3-websocket, python3-pil and FFmpeg installed, run the following command from the project root.

```sh
xvfb-run -a -s "-screen 0 2048x2048x24" /usr/bin/python3 -B tools/gallery/build.py .work/gallery/docs/media
```

<a id="russian"></a>

## Русский

Задача gallery запускает локальный сервер с временной копией интерфейса EGit. Только эта копия использует демонстрационные данные из demo.json. Обычный Google Chrome запускается с временным профилем на виртуальном дисплее Xvfb. Задача снимает по 28 экранов на каждом языке, проверяет время коммитов и размеры снимков, создаёт миниатюры WebP и две GIF по 20 кадров. Сценарий проверяет подгрузку страниц и поиск по всем 625 коммитам. Для снимков проектов проверяются активный репозиторий, навигация и даты во всех строках. Артефакт проверки PR доступен семь дней.

Отправьте ветку release/* от имени LunevNF в официальный репозиторий. Дождитесь prepare_gallery и откройте PR в main на итоговом коммите бота. Бот одной атомарной отправкой обновляет gallery и ссылки в ветке выпуска. Если ветка изменилась, дождитесь подготовки и переоткройте PR для проверки нового коммита. Пакеты публикуются только после слияния. Для правок только README, руководства по сценариям и галереи сборка пакетов пропускается.

Чтобы изменить сценарий, обновите capture.py, демонстрационные данные и оба описания галереи в docs/media. Для локальной проверки в Ubuntu выполните команду выше из корня проекта.
