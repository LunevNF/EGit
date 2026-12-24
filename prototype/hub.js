'use strict';
const app=document.querySelector('#app'), dialog=document.querySelector('dialog'), notice=document.querySelector('#notice');
const icon=n=>hubIcons[n]||explorerIcon(n,16);
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const btn=(id,label,i='',cls='',tip='')=>`<button type="button" data-do="${id}" class="${cls}" ${tip?'data-tip="'+esc(tip)+'"':''} ${label?'':'aria-label="'+esc(tip)+'"'}>${icon(i)}${label}</button>`;
const tab=(id,text,on,i='')=>btn(id,text,i,'tab').replace('<button',`<button aria-pressed="${on}"`);
const field=(name,title,value='',hint='')=>`<label>${title}<input required name="${name}" value="${esc(value)}" placeholder="${esc(hint)}" pattern=".*\\S.*"></label>`;
const pane=(title,body,tools='')=>`<section><header><h2>${title}</h2>${tools}</header>${body}</section>`;
const path=(a,b)=>`<span class="route"><code>${esc(a)}</code>${icon('arrow-right')}<code>${esc(b)}</code></span>`;
const providers=['Forgejo','GitHub','GitLab'], hosts=['git.example.org','github.com','gitlab.com'];
const repositories=['Atlas/android-client','Atlas/desktop','Atlas/mobile/ios-client'];
let site=0,repo=repositories[site];
const brand=()=>providers[site].toLowerCase();
const requestLabel=()=>site===2?'Создать MR':'Создать PR';
const ciName=()=>providers[site]+(site===2?' CI/CD':' Actions');
const pages=['Сервер','Запросы','Релизы','Git Flow'];
const kinds=['Задача','Релиз','Срочное исправление'], prefixes=['feature','release','hotfix'];
const commits=[
 ['a87dc10','Исправить восстановление последней сессии','Анна','5 мин'],
 ['d19ae43','Сохранить фильтры при смене проекта','Михаил','18 мин'],
 ['a84be17','Обновить экран уведомлений','Анна','34 мин'],
 ['8c7bbd9','Ускорить открытие списка задач','Иван','1 ч'],
 ['b135fc9','Добавить проверку подключения','Михаил','2 ч'],
 ['069af67','Запомнить выбранную тему','Анна','3 ч'],
 ['5d43efb','Исправить перенос длинных названий','Иван','4 ч'],
 ['37ffdcd','Обновить зависимости клиента','Иван','вчера']
];
let reviews=[
 ['Сохранить черновик при потере сети','feature/offline','develop','Анна','Добавлены локальное сохранение формы и повторная отправка после восстановления связи.',128],
 ['Обновить навигацию по проектам','feature/navigation','develop','Иван','Изменён порядок разделов и добавлен быстрый переход к избранному.',127],
 ['Исправить вход по ссылке','hotfix/login','main','Михаил','Проверка ссылки до открытия приложения.',126],
 ['Показать время синхронизации','feature/sync','develop','Иван','Время обновления теперь видно в списке.',125,true]
];
let releases=[['v2.8.1','Восстановление сессии','Исправлено повторное открытие приложения после потери связи.','Сегодня'],['v2.8.0','Уведомления','Добавлены группировка и фильтр событий.','12 марта'],['v2.7.0','Проекты','Быстрый переход между проектами.','2 марта']];
const accounts=providers.map((_,p)=>({p,host:hosts[p],user:'alex',online:true}));
let bound=accounts[0], provider=0, author='Алексей Орлов',email='alex@example.org';
let term=location.search.includes('terminal'),page=0,branch='main',incoming=3,outgoing=0,filter=0,q='',selected=0,closed=false;
let logs=['Извлечены изменения из origin','Проверено подключение по SSH'], timer,restore;
const states=repositories.map((_,i)=>({bound:accounts[i],author,email,branch,incoming,outgoing,logs:[...logs],reviews:structuredClone(reviews),releases:structuredClone(releases)}));
function switchRepo(i){
 states[site]={bound,author,email,branch,incoming,outgoing,logs,reviews,releases};
 site=i;repo=repositories[i];
 ({bound,author,email,branch,incoming,outgoing,logs,reviews,releases}=states[i]);
 closed=false;go(page);back()
}
function flash(t){(dialog.open?dialog:document.body).append(notice);notice.textContent=t;clearTimeout(timer);timer=setTimeout(()=>notice.textContent='',3000)}
const row=(id,content,on=false)=>`<button data-do="${id}" class="row" aria-pressed="${on}">${content}</button>`;
const accButton=()=>btn('accounts',bound?.online?'@'+esc(bound.user):'Подключить аккаунт','user-round',bound?.online?'':'primary','Аккаунты и серверы');
function render(){
 document.title='EGit | '+pages[page]+(term?' (Терминал)':'');
 document.body.classList.toggle('term',term);
 const html=[overview,library,library,flow][page]();
 app.innerHTML=`<div class="top"><img alt="" src="egit.svg"><strong>EGit</strong><small class="demo" data-tip="Все действия выполняются на примерах, без обращения к серверу">Демо</small><span class="sep"></span>
 ${btn('repos',repo+icon('down'),brand(),'','Выбрать репозиторий')}<code class="branch">${icon('branch')}${esc(branch)}</code>
 <div class="end">${accButton()}${btn('mode',term?'GUI':'Терминал',term?'monitor':'terminal')}</div></div>
 <main><nav>${pages.map((t,i)=>tab('page'+i,(term?`<kbd>${i+1}</kbd>`:'')+t,i===page,['server','pr','tag','graph'][i])).join('')}</nav>
 ${html}</main><footer>${term?'<kbd>1-4</kbd> Разделы <kbd>A</kbd> Аккаунты <kbd>F</kbd> Извлечь <kbd>Tab</kbd> Фокус <kbd>J / K</kbd> Строки <kbd>Enter</kbd> Выбор <kbd>Esc</kbd> Назад':'Прототип EGit. Изменения остаются в демо.'}</footer>`;
}
function overview(){
 const rows=commits.map(([sha,title,user,time],i)=>{
 const direction=i<incoming?'behind':i<outgoing?'ahead':'';
 if(filter && direction!==['','behind','ahead'][filter])return '';
 return `<div class="commit"><span class="${direction}">${icon(direction||'git-commit-horizontal')}</span><span>${title}</span><small>${user}</small><code>${sha}</code><small>${time}</small></div>`;
 }).join('');
 const tools=btn('fetch','','fetch','','Извлечь сведения о ветках без изменения файлов')+btn('pull','','pull','','Вытянуть изменения без создания коммита слияния')+btn('push','','up','','Отправить коммиты в origin');
 return `<div class="columns"><div>${pane('Синхронизация',`<div class="pad flex">${path(branch,'origin/'+branch)}<span class="end ok">${icon('check')} Рабочая копия чистая</span></div>
 <div class="tabs">${tab('filter0','История',filter===0)}${tab('filter1','Входящие '+incoming,filter===1,'behind')}${tab('filter2','Исходящие '+outgoing,filter===2,'ahead')}</div>
 ${rows||'<p>Нет коммитов для передачи.</p>'}`,tools)}</div>
 <aside>${pane('Подключение',`<div class="pad stack"><b>${icon(brand())}${providers[site]} <small>origin</small></b><span>${hosts[site]}</span><div class="flex ssh"><code>git@${hosts[site]}:${repo}.git</code>${btn('copy','','copy','','Скопировать адрес SSH')}</div>
 <div class="flex"><small>API</small>${bound?.online?'@'+esc(bound.user):'Нет подключения'}${btn('accounts','Аккаунты','user-round','end')}</div></div>`)}
 ${pane('Автор коммитов',`<div class="pad stack"><b>${esc(author)}</b><small>${esc(email)}</small></div>`,btn('author','','edit','','Изменить автора только в этом репозитории'))}
 ${pane('Последние операции',logs.slice(0,4).map(t=>`<div class="event">${icon('circle-check')}${esc(t)}</div>`).join(''))}</aside></div>`
}
function library(){
 const pr=page===1;
 if(!bound?.online)return pane(pr?'Запросы на слияние':'Релизы',`<p>Для доступа к ${repo} выберите аккаунт ${providers[site]} на ${hosts[site]}.</p><div class="pad">${accButton()}</div>`);
 const data=pr?reviews:releases;
 const ids=data.map((r,i)=>i).filter(i=>(!pr||!!data[i][6]===closed)&&data[i].slice(0,6).join(' ').toLowerCase().includes(q.toLowerCase()));
 if(!ids.includes(selected))selected=ids[0];
 const list=ids.map(i=>{const r=data[i];return row('item'+i,`${icon(pr?'pr':'tag')}<span>${esc(pr?r[0]:r[1])}<small>${esc(pr?(site===2?'!':'#')+r[5]+'   '+r[3]:r[0]+'   '+r[3])}</small></span>`,selected===i)}).join('');
 const r=data[selected];
 const detail=r?pane(pr?(site===2?'MR !':'PR #')+r[5]:esc(r[0]),`<div class="pad stack"><h3>${esc(pr?r[0]:r[1])}</h3>
 ${pr?path(r[1],r[2]):''}<p>${esc(pr?r[4]:r[2])}</p>
 ${pr?`<b>${icon('user-round')}${esc(r[3])}</b><span class="ok">${icon('check')}${closed?'Слито':'Проверки пройдены'}</span>`:`<small>${r[3]}</small>`}</div>`):'';
 return `<div class="columns library"><div>${pane(pr?'Запросы на слияние':'Релизы',`<div class="pad flex wrap">${pr?tab('open','Открытые',!closed)+tab('closed','Закрытые',closed):''}<input id="find" aria-label="Поиск" placeholder="Поиск" value="${esc(q)}"></div>${list||'<p>Ничего не найдено</p>'}`,(pr?'':btn('tag','Отправить тег','up'))+btn(pr?'newPR':'publish',pr?requestLabel():'Новый релиз','plus','primary'))}</div><aside>${detail}</aside></div>`;
}
function flow(){
 const k=prefixes.indexOf(branch.split('/')[0]);
 return `<div class="columns"><div>${pane('Текущая ветка',`<div class="pad flex wrap"><code class="branch">${icon('branch')}${esc(branch)}</code>
 ${btn('newPR',requestLabel(),'pr') }${k>=0?btn('finish',['Завершить задачу','Завершить релиз','Завершить исправление'][k],'git-merge'):''}</div>`)}
 ${pane('Начать работу',kinds.map((name,i)=>row('start'+i,`${icon(['branch','rocket','wrench'][i])}<span>${name}</span>${path(i===2?'main':'develop',prefixes[i]+'/*')}${icon('right')}`)).join(''))}</div>
 <aside>${pane('Сборки',`<div class="pad stack"><b>${icon(brand())}${ciName()}</b><span class="ok">${icon('check')}Последняя сборка main прошла</span><div>${btn('ci','Открыть сборки','external-link')}</div></div>`)}
 ${pane('Куда попадут изменения',`<p>${k<0?'Выберите тип работы для создания отдельной ветки.':k===0?'При завершении задача вольётся в develop.':'При завершении изменения попадут в main и develop. В main будет создан тег.'}</p>`)}</aside></div>`
}

function modal(title,body,submit='',action){
 if(!dialog.open)restore=document.activeElement?.dataset.do;
 dialog.innerHTML=`<form><header><h2>${title}</h2>${btn('close','','close','','Закрыть')}</header><div class="pad stack">${body}</div>
 ${submit?`<div class="actions">${btn('close','Отмена')}<button class="primary">${submit}</button></div>`:''}</form>`;
 dialog.querySelector('form').onsubmit=e=>{e.preventDefault();const values=Object.fromEntries(new FormData(e.target));if(action(values)!==false)back()};
 if(!dialog.open)dialog.showModal();
 (dialog.querySelector('input')||dialog.querySelector('[aria-pressed=true]')||dialog.querySelector('button'))?.focus();
}
function back(){document.body.append(notice);dialog.close();render();app.querySelector('[data-do="'+restore+'"]')?.focus({preventScroll:true})}
function cancel(){
 if(dialog.querySelector('[name=user]'))return profiles();
 back()
}
dialog.oncancel=e=>{e.preventDefault();cancel()};
function profiles(){
 const list=accounts.map((a,i)=>{
 if(a.p!==provider)return '';
 const match=provider===site&&a.host===hosts[site];
 return `<article><div class="flex"><b>${icon(providers[provider].toLowerCase())}${esc(a.host)}</b><small class="end">${a.online?'Подключён':'Нет подключения'}</small></div>
 <div class="flex"><code>@${esc(a.user)}</code><div class="end">${a.online?(bound===a?'<span class="ok">Привязан</span>':match?btn('bind'+i,'Привязать'):'' )+btn('logout'+i,'Выйти'):btn('login'+i,'Войти','log-in','primary')}</div></div></article>`
 }).join('');
 modal('Аккаунты',`<div class="tabs">${providers.map((p,i)=>tab('provider'+i,p,provider===i,p.toLowerCase())).join('')}</div>
 <small>${repo} на ${hosts[site]}</small>${list}
 <div class="flex wrap">${btn('add','Добавить аккаунт','plus') }${btn('custom','Другой сервер','server')}</div>
 <small>Привязать к репозиторию можно аккаунт с его сервера. Для Git используется SSH. Автор коммитов задаётся отдельно.</small>`);
}
function connect(custom){
 const redirect='http://127.0.0.1:48127/callback';
 modal(providers[provider]+' / '+(custom?'Другой сервер':'Добавить аккаунт'),
 (custom?field('url','Адрес HTTPS','https://')+field('id','Client ID','','Публичный ID приложения')+`<div class="flex"><code>${redirect}</code>${btn('redirect','','copy','','Скопировать адрес возврата')}</div>`:`<b>${hosts[provider]}</b>`)+field('user','Имя в демо','','alex-work')+'<small>Имитация входа. Сервер может предоставить приложению доступ ко всей учётной записи. Не вводите секреты.</small>','Подключить',v=>{
 let host=hosts[provider];
 if(custom){try{const u=new URL(v.url);if(u.protocol!=='https:'||u.username||u.password)throw Error();host=u.host}catch{flash('Укажите HTTPS-адрес сервера');return false}}
 if(accounts.some(a=>a.p===provider&&a.user===v.user&&a.host===host)){flash('Такой аккаунт уже добавлен');return false}
 accounts.push({host,user:v.user,p:provider,online:true});profiles();return false;
 });
}
function createPR(){
 if(!bound?.online){provider=site;return profiles()}
 modal('Новый запрос на слияние',field('from','Из ветки',branch)+field('to','В ветку',/^(release|hotfix)\//.test(branch)?'main':'develop')+field('name','Заголовок')+'<label>Описание<textarea name="desc"></textarea></label>',requestLabel(),v=>{
 if(v.from===v.to){flash('Выберите разные ветки');return false}
 reviews.unshift([v.name,v.from,v.to,bound.user,v.desc,reviews[0][5]+1]);go(1);closed=false;
 })
}
function go(i){page=i;selected=0;q='';filter=0}
function log(t){logs.unshift(t);flash(t)}
function copy(text){navigator.clipboard?.writeText(text).then(()=>flash('Скопировано'),()=>flash('Копирование недоступно'))}
function act(id){
 const i=Number(id.slice(-1));
 if(id==='close')return cancel();
 if(id==='repos')return modal('Репозитории',repositories.map((r,j)=>row('repo'+j,icon(providers[j].toLowerCase())+'<span>'+r+'<small>'+hosts[j]+'</small></span>',site===j)).join(''));
 if(id.startsWith('repo'))return switchRepo(i);
 if(id==='accounts'){provider=site;return profiles()}
 if(id.startsWith('provider')){provider=i;return profiles()}
 if(id==='add'||id==='custom')return connect(id==='custom');
 if(id==='redirect')return copy('http://127.0.0.1:48127/callback');
 if(id==='copy')return copy('git@'+hosts[site]+':'+repo+'.git');
 if(/^(bind|login|logout)/.test(id)){
 const a=accounts[Number(id.match(/\d+$/)[0])];
 if(id.startsWith('bind')){bound=a;flash('Аккаунт привязан');return back()}
 a.online=id.startsWith('login');return profiles()
 }
 if(id.startsWith('page')&&i!==page)go(i);
 if(id.startsWith('item'))selected=Number(id.slice(4));
 if(id.startsWith('filter'))filter=i;
 if(id==='closed'||id==='open'){closed=id==='closed';q=''}
 if(id==='mode'){term=!term;history.replaceState(null,'',location.pathname+(term?'?terminal':''))}
 if(id==='author')return modal('Автор в этом репозитории',field('name','Имя',author)+field('email','Почта',email).replace('<input','<input type="email"'),'Сохранить',v=>{author=v.name;email=v.email});
 if(id==='fetch'){log('Сведения из origin обновлены');if(page!==0)return}
 if(id==='pull'||id==='push'){
 const pull=id==='pull',count=pull?incoming:outgoing;
 if(!count)return flash(pull?'Нет входящих коммитов':'Нет исходящих коммитов');
 return modal(pull?'Вытянуть изменения':'Отправить изменения',path(...(pull?['origin/'+branch,branch]:[branch,'origin/'+branch]))+'<p>Коммитов: '+count+(pull?'. Только fast-forward.':'.')+'</p>',pull?'Вытянуть':'Отправить',()=>{log((pull?'Получено коммитов: ':'Отправлено коммитов: ')+count);incoming=outgoing=filter=0})
 }
 if(id==='tag')return modal('Отправить тег',field('tag','Тег для origin','v2.8.2'),'Отправить',v=>log('Тег '+v.tag+' отправлен в origin'));
 if(id==='publish')return modal('Новый релиз',field('tag','Тег','v2.8.2')+field('name','Название')+'<label>Описание<textarea name="desc"></textarea></label>','Опубликовать',v=>{if(releases.some(r=>r[0]===v.tag)){flash('Тег уже занят');return false}releases.unshift([v.tag,v.name,v.desc,'Сейчас']);go(2)});
 if(id==='newPR')return createPR();
 if(id.startsWith('start'))return modal(kinds[i],path(i===2?'main':'develop',prefixes[i]+'/*')+field('name',i?'Версия':'Название ветки',i?'2.9.0':'profile'),'Создать ветку',v=>{branch=prefixes[i]+'/'+v.name;incoming=outgoing=0;log('Создана '+branch)});
 if(id==='finish')return modal('Завершение работы',path(branch,branch.startsWith('feature/')?'develop':'main')+'<p>'+(branch.startsWith('feature/')?'Слияние в develop.':'После слияния будет создан тег и обновлена ветка develop.')+' Исходная ветка сохранится.</p>','Завершить',()=>{branch='develop';outgoing=1;filter=0;log('Слияние выполнено')});
 if(id==='ci')return modal(ciName(),'<p>В клиенте здесь откроется страница сборок в браузере.</p><code>https://'+hosts[site]+'/'+repo+(site===2?'/-/pipelines':'/actions')+'</code>');
 render();
 const target=app.querySelector('[data-do="'+id+'"]');
 target?.focus({preventScroll:true});
 if(id.startsWith('item')&&innerWidth<880)app.querySelector('aside')?.scrollIntoView({block:'nearest'});
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-do]');if(b)act(b.dataset.do)});
app.oninput=e=>{if(e.target.id==='find'){q=e.target.value;const pos=e.target.selectionStart;render();const f=document.querySelector('#find');f.focus();f.setSelectionRange(pos,pos)}};
document.addEventListener('keydown',e=>{
 if(e.ctrlKey||e.altKey||e.metaKey||dialog.open)return;
 if(e.target.tagName==='INPUT'){if(e.key==='Escape'){q='';render()}return}
 if(e.code==='Slash'&&document.querySelector('#find')){e.preventDefault();document.querySelector('#find').focus();return}
 const cmd={Digit1:'page0',Digit2:'page1',Digit3:'page2',Digit4:'page3',KeyA:'accounts',KeyF:'fetch',Escape:'page0'}[e.code];
 if(cmd){e.preventDefault();return act(cmd)}
 if(['KeyJ','KeyK','ArrowDown','ArrowUp'].includes(e.code)){
 const rows=[...app.querySelectorAll('.row')];if(!rows.length)return;
 e.preventDefault();const n=rows.indexOf(document.activeElement);
 rows[n<0?0:(n+rows.length+(['KeyJ','ArrowDown'].includes(e.code)?1:-1))%rows.length].focus()
 }
});
render();
