# Release gallery

[English](#english) | [Русский](#russian)

<a id="english"></a>

## English

The gallery job serves a temporary copy of the bundled UI on loopback. Only this copy uses the synthetic Git data in demo.json. The job starts windowed Google Chrome with a temporary profile on Xvfb. It captures 16 scenes in each language, checks timestamps and image dimensions, then generates WebP previews and two 12-frame GIFs. The history tour checks pagination and searches all 625 commits. The actions and search frames are used only in the GIFs. The PR artifact is available for seven days.

Only a successful release of the latest version updates the gallery branch. The job uses a normal fast-forward push. It cannot change main through this step. If publication fails, rerun the release job with the original artifacts. Do not edit the generated images manually.

To change a scene, update capture.py, the fixture and both gallery indexes under docs/media. On Ubuntu with Chrome, Xvfb, xauth, python3-websocket, python3-pil and FFmpeg installed, run the following command from the project root.

```sh
xvfb-run -a -s "-screen 0 2048x2048x24" /usr/bin/python3 -B tools/gallery/build.py .work/gallery/docs/media
```

<a id="russian"></a>

## Русский

Задача gallery запускает локальный сервер с временной копией интерфейса EGit. Только эта копия использует демонстрационные данные из demo.json. Обычный Google Chrome запускается с временным профилем на виртуальном дисплее Xvfb. Задача снимает по 16 экранов на каждом языке, проверяет время коммитов и размеры снимков, создаёт миниатюры WebP и две GIF по 12 кадров. Сценарий проверяет подгрузку страниц и поиск по всем 625 коммитам. Кадры с меню действий и поиском входят только в GIF. Артефакт проверки PR доступен семь дней.

Ветка gallery обновляется после успешной публикации последней версии. Этот шаг не изменяет main. Если отправить изображения не удалось, повторите задачу release с исходными артефактами. Вручную редактировать изображения не нужно.

Чтобы изменить сценарий, обновите capture.py, демонстрационные данные и оба описания галереи в docs/media. Для локальной проверки в Ubuntu выполните команду выше из корня проекта.
