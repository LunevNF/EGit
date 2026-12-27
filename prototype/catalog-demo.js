'use strict';

const catalogMessages = {
  "ui.projects": "Проекты",
  "batch.selected": "Выбрано",
  "batch.visible": "Выбрать все репозитории по фильтру, включая свёрнутые папки",
  "batch.localOnly": "Только локально",
  "batch.noBinding": "Ветка не привязана",
  "batch.synced": "Синхронизировано по данным последнего извлечения",
  "batch.fetchFailed": "Сбой извлечения",
  "batch.problems": "Ошибки репозиториев",
  "batch.recheck": "Повторить проверки",
  "batch.pullConfirm": "Обновить чистые ветки только перемоткой вперёд? Файлы на диске изменятся.",
  "batch.pushConfirm": "Отправить исходящие коммиты в указанные ветки без принудительной перезаписи?",
  "batch.noPush": "Нет исходящих коммитов",
  "batch.noPull": "Нет известных входящих. Сначала извлеките данные.",
  "batch.unavailable": "Пропущено при проверке безопасности",
  "batch.done": "Выполнено",
  "catalog.skipped": "Пропущено",
  "ui.branchName": "Имя ветки",
  "ui.server": "Сервер",
  "ui.fetch": "Извлечь",
  "ui.pull": "Вытянуть",
  "ui.push": "Отправить",
  "batch.refresh": "Обновить статус",
  "batch.changed": "С изменениями",
  "batch.files": "Изменённые файлы",
  "batch.other": "Другие ветки",
  "batch.unmerged": "Не влита в HEAD",
  "batch.behind": "Входящие",
  "batch.ahead": "Исходящие",
  "batch.clean": "Без изменений",
  "batch.untracked": "Нет отслеживания",
  "batch.gone": "Ветка удалена на сервере",
  "batch.local": "Счётчики рассчитаны по локальным данным. «Извлечь» обновит их с серверов.",
  "batch.confirm": "Извлечь данные с этих серверов? Рабочие файлы и локальные ветки останутся без изменений.",
  "batch.skip": "Сервер не определён",
  "batch.error": "Ошибка",
  "batch.ok": "Извлечено",
  "batch.stop": "Остановить очередь",
  "batch.pending": "Проверка",
  "batch.unknownHint": "Нажмите «Обновить статус», чтобы проверить репозитории в этой папке.",
  "batch.unknown": "Не проверено",
  "batch.filters": "Проверено без фильтров Git",
  "batch.conflicts": "Конфликты",
  "batch.all": "Все",
  "batch.cancel": "Отмена",
  "batch.close": "Закрыть",
  "batch.stopped": "Остановлено",
  'catalog.folders': 'Папки проектов',
  'catalog.repos': 'Репозитории',
  'catalog.other': 'Вне этой папки',
  'catalog.empty': 'Выберите папку, чтобы найти в ней репозитории Git.',
  'catalog.none': 'В этой папке репозитории Git не найдены.',
  'catalog.scope': 'Поиск внутри проекта',
  'ui.nameBranchPath': 'Имя, ветка, путь',
  'ui.noResultsTryPartOf': 'Ничего не найдено. Попробуйте часть пути или имени ветки.',
  'ui.history': 'История',
  'ui.changes': 'Изменения',
  'ui.allProjects': 'Все проекты',
  'ui.findingProjects': 'Поиск проектов...',
};
function t(key) {
  return catalogMessages[key];
}

let demoCatalog;
function resetCatalog(root, selected = root) {
  demoCatalog = {root, selected, query: '', collapsed: [], scroll: 0};
}
resetCatalog(new URLSearchParams(location.search).get('view') === 'catalog' ? '~/Demo' : '~');

function catalog() {
  const model = demoCatalog;
  const items = projects.map((project, index) => ({
    ...project, index, branch: states.get(index)?.branch ?? project.branch,
  })).filter(p => model.root === '~' || p.path.startsWith(model.root + '/') || p.path === model.root);
  const roots = [...new Set(['~', '~/Demo', '~/Demo/Cinema', '~/Demo/Studio', ...projects.filter(p => p.path.startsWith('~/'))
    .map(p => p.path.split('/').slice(0, 2).join('/'))])];

  const body = $('#body');
  body.classList.add('catalogPage');
  const rootTools = `
    <strong id="demoRoot" dir="ltr" data-tip="${esc(model.root)}">${esc(model.root)}</strong>
    <button id="chooseRoot" class="outline" aria-haspopup="dialog" aria-describedby="demoRoot">
      ${icon('folder')}Выбрать папку
    </button>`;
  const actions = btn('history', 'К графу', 'clock') +
    btn('init', 'Создать Git', 'plus', 'primary');
  body.innerHTML = window.catalogToolbar(rootTools,actions) + '<div id="catalogMount"></div>';
  $('#chooseRoot').onclick = () => {
    modal('Выбрать папку', `<div class="list" id="rootChoices">${roots.map(path => {
      const current = path === model.root;
      return `<button value="${esc(path)}"${current ? ' class="on" aria-current="true"' : ''}>
        ${icon('folder')}${path === '~' ? 'Все проекты' : esc(path)}
        ${current ? '<span class="spacer"></span>' + icon('check') : ''}
      </button>`;
    }).join('')}</div>`);
    $('#rootChoices .on')?.focus();
    $('#rootChoices').onclick = event => {
      const root = event.target.closest('button')?.value;
      if (!root) return;
      dialog.close();
      if (root === model.root) return;
      resetCatalog(root);
      render();
    };
  };
  window.mountCatalog($('#catalogMount'), {
    ...model, ...window.demoProjectSync, items, scanned: true, active: projects[repo].path,
    onSelect(path) { model.selected = path; },
    onQuery(text) { model.query = text; },
    onFold(paths) { model.collapsed = paths; },
    onOpen(project, next) {
      model.scroll = $('.catalogRows').scrollTop;
      activate(project.index);
      dispatch(next);
    },
  });
  const container=$('#catalogMount');
  const commands=container.querySelector('.scopeSelection .scopeCommands');
  const local=container.querySelector('.catalogSync > .scopeCommands');
  commands.prepend(...local.children);
  local.remove();
  setupSyncButtons(commands);
  $('.catalogRows').scrollTop = model.scroll;
}
