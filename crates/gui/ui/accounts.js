'use strict';
window.openAccounts = async function (initial) {
  const services = {
    github: ['GitHub', 'Доступ к публичным и приватным репозиториям (repo).'],
    gitlab: ['GitLab', 'Чтение и запись через API всех доступных проектов и групп.'],
    forgejo: ['Forgejo', 'Сервер может предоставить доступ ко всей учётной записи.'],
  };
  modal('Аккаунты', `<div class="accounts">
    <div class="providers">${Object.entries(services).map(([id,[name]]) =>
      '<button data-service="'+id+'">'+name+'</button>').join('')}</div>
    <div class="identity"><strong></strong><span></span></div>
    <div class="scope"></div>
    <div role="status" aria-live="polite"></div>
    <div class="row"><button class="primary" data-op="login">Войти через браузер</button>
    <button data-op="cancel" hidden>Отменить вход</button>
    <button data-op="whoami">Проверить вход</button>
    <button data-op="logout">Выйти на устройстве</button></div>
    <details><summary>Другой сервер</summary>
      <form><label>Адрес HTTPS<input type="url" required placeholder="https://git.example.org"></label>
      <label>Client ID<input required autocomplete="off" placeholder="Открытый ID приложения"></label>
      <small></small><div class="row"><button class="primary">Сохранить</button>
      <button type="button" data-op="reset-profile">Вернуть исходный сервер</button></div></form>
    </details></div>`);
  const root = box.querySelector('.accounts');
  const get = selector => root.querySelector(selector);
  const control = op => get('[data-op="'+op+'"]');
  const status = get('[role=status]');
  const form = get('form');
  let provider = Object.hasOwn(services,initial) ? initial : 'github';
  let active = false;
  let cancellation;
  const api = (op, value='', base='') =>
    invoke('hosting',{provider, project:'', op, value, base, head:''});
  const visible = () => box.open && root.isConnected;
  function busy(value) {
    for (const el of root.querySelectorAll('button:not([data-op=cancel]),input')) el.disabled = value;
    control('cancel').hidden = !active;
  }
  async function load(note='') {
    busy(true);
    for (const button of root.querySelectorAll('[data-service]')) {
      button.setAttribute('aria-pressed',String(button.dataset.service === provider));
    }
    get('details').hidden = true;
    for (const op of ['whoami','logout','login']) control(op).hidden = true;
    get('strong').textContent = services[provider][0];
    get('.identity span').textContent = '';
    get('.scope').textContent = services[provider][1];
    status.textContent = 'Проверяем настройки...';
    try {
      const p = JSON.parse(await api('profile'));
      get('strong').textContent = p.host || 'Укажите сервер';
      get('.identity span').textContent = p.externalToken ? 'Токен окружения' : p.connected ? 'Есть сеанс' : 'Нет подключения';
      control('whoami').hidden = !p.connected;
      control('logout').hidden = !p.connected || p.externalToken;
      control('login').hidden = p.connected || !p.configured;
      get('details').hidden = p.managed || p.connected;
      get('details').open = !p.configured;
      form.reset();
      form.elements[0].value = p.host;
      control('reset-profile').hidden = !p.custom;
      get('small').textContent = provider === 'github' ? 'Включите Device Flow у приложения GitHub.' :
        'Адрес возврата для публичного клиента - http://127.0.0.1:48127/callback';
      status.textContent = note || (!p.configured && p.managed ? 'Проверьте адрес и Client ID в переменных окружения.' : '');
    } catch (e) { status.textContent = String(e); }
    finally {
      busy(false);
      if (visible() && !document.activeElement?.closest?.('button,input,summary')) {
        get('[aria-pressed=true]')?.focus();
      }
    }
  }
  function cancel() {
    if (!active || cancellation) return cancellation;
    control('cancel').hidden = true;
    status.textContent = 'Отменяем вход...';
    cancellation = api('oauth-cancel').catch(e => {
      cancellation = undefined;
      if (visible() && active) {
        control('cancel').hidden = false;
        status.textContent = String(e);
      }
    });
    return cancellation;
  }
  // The palette and the account panel share one dialog. Its previous close
  // event can arrive after this panel has already replaced the palette.
  function closed() {
    if (visible()) return;
    box.removeEventListener('close',closed);
    cancel();
  }
  box.addEventListener('close',closed);
  async function run(op, ...args) {
    active = op === 'login';
    cancellation = undefined;
    busy(true);
    if (active) control('cancel').focus();
    status.textContent = active ? 'Подтвердите вход в браузере...' : 'Ожидание ответа...';
    let note;
    try {
      note = await api(op,...args);
      if (active && provider === 'github') {
        if (cancellation) await cancellation;
        if (!visible()) return cancel();
        if (cancellation) note = 'Вход отменён';
        else {
          status.textContent = note;
          note = await api('oauth-wait');
        }
      }
    } catch (e) {
      if (op === 'configure') {
        busy(false);
        status.textContent = String(e);
        return;
      }
      note = String(e);
    } finally {
      if (cancellation) await cancellation;
      active = false;
    }
    if (visible()) await load(note);
  }
  form.onsubmit = e => {
    e.preventDefault();
    run('configure',form.elements[0].value,form.elements[1].value);
  };
  root.onclick = e => {
    const {service,op} = e.target.dataset;
    if (service) {
      provider = service;
      load();
    } else if (op === 'cancel') cancel();
    else if (op) run(op);
  };
  await load();
};
