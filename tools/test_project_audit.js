'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ui = name => fs.readFileSync(path.join(__dirname,'../crates/gui/ui',name),'utf8');

for (const page of ['index.html','terminal.html']) {
  assert.match(ui(page), /src="project-audit\.js"/);
  assert.match(ui(page), /href="project-audit\.css"/);
}
assert.match(ui('explorer.js'), /window\.openProjectAudit\(n\.path\)/);
assert.equal(ui('terminal-explorer.js').match(/window\.openProjectAudit\(path\)/g).length,2);

function element(tag) {
  const elements = new Map();
  return {
    tag, style:{}, children:[], hidden:true, textContent:'',
    append(...items) {this.children.push(...items);},
    replaceChildren(...items) {this.children=items;},
    get firstChild() {return this.children[0];},
    querySelector(selector) {
      if (!elements.has(selector)) elements.set(selector,element(selector));
      return elements.get(selector);
    },
    querySelectorAll(tag) {
      return this.children.flatMap(child=>child.tag ? [...(child.tag===tag?[child]:[]),...child.querySelectorAll(tag)] : []);
    },
    setAttribute(){},focus(){},remove(){},
    showModal(){this.open=true;},
    close(){this.open=false;this.onclose();},
  };
}

const sample = [
  'Repositories 3    Folders 177    Skipped 655','Staged 3    Unstaged 0    Untracked 14',
  '## Largest changes','src    12    3 MiB','pkg    6    1 MiB',
  '## Findings (1)','### [Risk] Overlap','<img src=x>',
  '## Structure','### api (Repository)    18    4 MiB','main',
  '## Пропущено (655)','### __pycache__ (655)','cache\n'.repeat(655),
].join('\n');
const tick = () => new Promise(resolve=>setImmediate(resolve));
function audit(invoke) {
  const body = element('body');
  const copied = [];
  const context = vm.createContext({
    window:{}, invoke, icon:()=>'', t:key=>key, uiLanguage:()=>'ru',
    navigator:{clipboard:{writeText:s=>copied.push(s)}},
    document:{body,createElement:element,createDocumentFragment:()=>element('fragment'),querySelector:()=>null},
    clearTimeout,setTimeout,
  });
  vm.runInContext(ui('project-audit.js'), context);
  context.window.openProjectAudit('/private/path');
  return {dialog:body.firstChild, find:key=>body.firstChild.querySelector(key), copied};
}

(async()=>{
  let attempts=0;
  const cancelled=[];
  const {dialog, find, copied} = audit(async (op,args)=>{
    if (op==='audit_start') {
      assert.equal(args.path,'/private/path');
      assert.equal(args.russian,true);
      return ++attempts;
    }
    if (op==='audit_cancel') return cancelled.push(args.id);
    assert.equal(op,'audit_poll');
    assert.equal(args.id,attempts);
    return attempts===1 ? {error:'Cannot read project'} : {report:sample};
  });
  await tick();
  assert.equal(find('[role=alert]').textContent,'Cannot read project');
  assert.equal(find('[data-retry]').hidden,false);
  await find('[data-retry]').onclick();
  const report=find('.auditReport');
  const [ranked,findings,structure,skipped]=report.children;
  assert.equal(find('.auditSummary').children.length,6);
  assert.equal(ranked.open,true);
  assert.equal(ranked.children[2].children[1].firstChild.style.width,'50%');
  assert.equal(findings.firstChild.firstChild.textContent,'Findings (1)');
  assert.equal(findings.children[1].firstChild.firstChild.className,'auditLabel auditRisk');
  assert.equal(findings.children[1].children[1].textContent,'<img src=x>');
  assert.equal(structure.open,false);
  assert.equal(structure.children[1].firstChild.firstChild.firstChild.textContent,'api (Repository)');
  assert.equal(skipped.open,false);
  assert.equal(skipped.children[1].children[1].textContent.split('\n').length,655);
  find('[data-expand]').onclick();
  assert.ok(report.querySelectorAll('details').every(el=>el.open));
  find('[data-collapse]').onclick();
  assert.ok(report.querySelectorAll('details').every(el=>!el.open));
  await find('[data-copy]').onclick();
  assert.deepEqual(copied,[sample]);
  dialog.close();
  assert.deepEqual(cancelled,[1]);

  for (const delay of ['audit_start','audit_poll']) {
    let finish;
    const ids=[];
    const pending=audit(async (op,args)=>{
      if (op===delay) return new Promise(resolve=>{finish=resolve;});
      if (op==='audit_cancel') return ids.push(args.id);
      if (op==='audit_start') return 42;
      throw new Error('Unexpected request '+op);
    });
    await tick();
    pending.dialog.close();
    finish(delay==='audit_start' ? 42 : {report:sample});
    await tick();
    assert.deepEqual(ids,[42]);
    assert.equal(pending.find('[data-copy]').hidden,true);
  }
  console.log('Project audit menus, read-only report, copy, retry and cancellation passed');
})().catch(error=>{console.error(error);process.exitCode=1;});
