// Read-only local checks, shared by desktop and terminal command windows.
async function previewMerge(path, base, head, remote = false, expected = '') {
  const source = remote
    ? 'Локальные снимки origin. Для актуализации выполните Fetch. Решение принимает сервер.'
    : 'Локальная проверка коммитов. Незакоммиченные правки не учитываются.';
  const context = [head + ' -> ' + base, source];
  try {
    const raw = await invoke('action', {
      path, op: 'merge-preview', value: JSON.stringify({ base, head, remote }),
    });
    const result = JSON.parse(raw);
    if (typeof result.clean !== 'boolean' || !Array.isArray(result.files) ||
        !result.files.every(file => typeof file === 'string') ||
        ![result.head, result.base].every(hash => /^(?:[\da-f]{40}|[\da-f]{64})$/i.test(hash)))
      throw Error('Некорректный результат проверки');
    context.push(result.head.slice(0, 10) + ' -> ' + result.base.slice(0, 10));
    if (expected && result.head.toLowerCase() !== expected.toLowerCase())
      throw Error('Исходная ветка origin отличается от PR / MR. Обновите снимок перед слиянием.');
    const clean = result.clean && result.files.length === 0;
    const status = clean ? 'Конфликтов не найдено' : 'Возможны конфликты слияния';
    return { clean, text: [status, ...context, ...result.files].join('\n') };
  } catch (error) {
    return { clean: false, text: ['Слияние не проверено', ...context, String(error)].join('\n') };
  }
}

async function previewRequest(path, args) {
  if (args.op === 'create') return previewMerge(path, args.base, args.head, true);
  try {
    const list = JSON.parse(await invoke('hosting', {
      provider: args.provider, project: args.project, op: 'reviews', base: '', head: '', value: '',
    }));
    const item = list.find(review => String(review.number) === String(args.head));
    if (!item?.to || !item.from) throw Error('Не найдены ветки открытого запроса');
    if (item.sha && item.sha.toLowerCase() !== args.value.toLowerCase())
      throw Error('Изменился исходный коммит. Обновите запрос перед слиянием.');
    return await previewMerge(path, item.to, item.from, true, args.value);
  } catch (error) {
    return { clean: false, text: 'Слияние запроса не проверено локально.\n' + String(error) };
  }
}

async function confirmMerge(title, detail, label, checks) {
  const reports = await Promise.all(checks);
  const clean = reports.every(report => report.clean);
  return dialog(title, [detail, ...reports.map(report => report.text)].join('\n\n'),
    clean ? label : label + ', несмотря на риск');
}

async function inspectMerge() {
  const { path, branch } = state;
  const id = revision;
  const branches = (await action('branches')).split(/\r?\n/).filter(Boolean);
  if (revision !== id || path !== state.path) return;
  const field = (name, label, value) =>
    '<label>' + label + '<input required autocomplete="off" name="' + name +
    '" list="mergeRefs" value="' + esc(value) + '"></label>';
  const target = ['main', 'develop', ...branches].find(name => branches.includes(name) && name !== branch);
  modal('Проверить слияние',
    '<form id="mergeCheck">' +
    field('head', 'Исходная ветка или SHA', 'HEAD') +
    field('base', 'Целевая ветка или SHA', target || '') +
    '<datalist id="mergeRefs">' + branches.map(name => '<option>' + esc(name) + '</option>').join('') +
    '</datalist><small>Проверка по локальным данным. Файлы и индекс останутся без изменений.</small>' +
    '<button class="primary">Проверить</button><pre role="status"></pre></form>');
  const form = $('#mergeCheck');
  const output = form.querySelector('pre');
  let token = 0;
  form.oninput = () => {
    ++token;
    output.textContent = '';
  };
  form.onsubmit = async event => {
    event.preventDefault();
    const current = ++token;
    const fields = new FormData(form);
    output.textContent = 'Проверяем...';
    const report = await previewMerge(path, fields.get('base').trim(), fields.get('head').trim());
    if (current === token && form.isConnected) output.textContent = report.text;
  };
}
