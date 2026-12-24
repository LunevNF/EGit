'use strict';

// The hidden field keeps the original form and change handlers. Only the
// EGit trigger and listbox participate in keyboard and pointer interaction.
(() => {
  let serial=0;
  function enhance(field) {
    if(field.inert || field.multiple)return;
    const previouslyFocused=field.matches(':focus');
    const label=field.getAttribute('aria-label') || field.labels?.[0]?.firstChild?.textContent.trim() || field.dataset.tip;
    const trigger=document.createElement('button');
    trigger.type='button';
    trigger.className='egSelect';
    trigger.dataset.field=field.id || field.name;
    trigger.setAttribute('aria-haspopup','listbox');
    trigger.setAttribute('aria-expanded','false');
    trigger.innerHTML='<span></span>'+window.explorerIcon('down',14);
    field.hidden=true;
    field.inert=true;
    field.after(trigger);
    const value=trigger.firstElementChild;
    const sync=()=>{
      value.textContent=field.selectedOptions[0]?.label || '';
      trigger.disabled=field.disabled;
      trigger.dataset.tip=label || value.textContent;
      trigger.dataset.tipDetail=field.parentElement.dataset.tip || value.textContent;
      trigger.setAttribute('aria-label',[label,value.textContent].filter(Boolean).join(': '));
    };
    sync();
    field.addEventListener('change',sync);
    if(previouslyFocused)trigger.focus({preventScroll:true});
    let panel,pressedOpen;
    trigger.onpointerdown=()=>{pressedOpen=panel?.matches(':popover-open');};
    trigger.onclick=e=>{
      e.stopPropagation();
      if(e.detail && pressedOpen){pressedOpen=false;return;}
      if(panel?.matches(':popover-open'))panel.hidePopover();else open();
    };
    trigger.onkeydown=e=>{
      e.stopPropagation();
      if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){
        e.preventDefault();
        open(e.key);
      }
    };
    function open(key){
      const options=[...field.options].filter(o=>!o.hidden && !o.disabled);
      if(!options.length || panel?.matches(':popover-open'))return;
      const menu=panel=document.createElement('div');
      menu.className='egOptions';
      menu.id='choices-'+ ++serial;
      menu.popover='auto';
      menu.tabIndex=-1;
      menu.setAttribute('role','listbox');
      menu.setAttribute('aria-label',label||'Выбор');
      const items=options.map((opt,i)=>{
        const item=document.createElement('div');
        item.id=menu.id+'-'+i;
        item.setAttribute('role','option');
        item.setAttribute('aria-selected',String(opt.selected));
        item.innerHTML=window.explorerIcon('check',15)+'<span></span>';
        item.lastElementChild.textContent=opt.label;
        item.onclick=()=>choose(i);
        item.onpointermove=()=>highlight(i,false);
        menu.append(item);
        return item;
      });
      const rect=trigger.getBoundingClientRect();
      const host=field.closest('dialog') || document.body;
      host.append(menu);
      trigger.setAttribute('aria-expanded','true');
      trigger.setAttribute('aria-controls',menu.id);
      const close=()=>menu.hidePopover();
      const scroll=e=>{if(!menu.contains(e.target))close();};
      menu.onbeforetoggle=e=>{
        if(e.newState!=='closed')return;
        trigger.setAttribute('aria-expanded','false');
        trigger.removeAttribute('aria-controls');
        window.removeEventListener('resize',close);
        window.removeEventListener('scroll',scroll,true);
        host.removeEventListener('close',close);
        queueMicrotask(()=>menu.remove());
      };
      menu.showPopover();
      menu.style.minWidth=Math.min(innerWidth-16,Math.max(rect.width,146))+'px';
      const below=innerHeight-rect.bottom-12, above=rect.top-12;
      const upward=menu.offsetHeight>below && above>below;
      menu.style.maxHeight=Math.min(320,Math.max(above,below))+'px';
      menu.style.left=Math.max(8,Math.min(rect.left,innerWidth-menu.offsetWidth-8))+'px';
      menu.style.top=(upward?rect.top-5-menu.offsetHeight:rect.bottom+5)+'px';
      let cursor=options.findIndex(o=>o.selected);
      let typed='',last=0;
      function highlight(i,scrollIntoView=true){
        cursor=(i+items.length)%items.length;
        items.forEach((item,n)=>item.classList.toggle('pointed',n===cursor));
        menu.setAttribute('aria-activedescendant',items[cursor].id);
        if(scrollIntoView)items[cursor].scrollIntoView({block:'nearest'});
      }
      function choose(i){
        close();
        trigger.focus({preventScroll:true});
        if(options[i].selected)return;
        field.selectedIndex=options[i].index;
        sync();
        field.dispatchEvent(new Event('input',{bubbles:true}));
        field.dispatchEvent(new Event('change',{bubbles:true}));
      }
      menu.onkeydown=e=>{
        e.stopPropagation();
        if(e.key==='Tab'){close();trigger.focus({preventScroll:true});return;}
        e.preventDefault();
        if(e.key==='Escape'){close();trigger.focus({preventScroll:true});return;}
        if(e.key==='Enter'||e.key===' ')return choose(cursor);
        if(e.key==='ArrowDown')return highlight(cursor+1);
        if(e.key==='ArrowUp')return highlight(cursor-1);
        if(e.key==='Home')return highlight(0);
        if(e.key==='End')return highlight(items.length-1);
        if(e.key.length!==1)return;
        typed=(Date.now()-last<650?typed:'')+e.key.toLowerCase();
        last=Date.now();
        const match=options.findIndex(o=>o.label.toLowerCase().startsWith(typed));
        if(match>=0)highlight(match);
      };
      menu.focus({preventScroll:true});
      highlight(key==='End'?items.length-1:key==='Home'?0:Math.max(cursor,0));
      window.addEventListener('resize',close);
      window.addEventListener('scroll',scroll,true);
      host.addEventListener('close',close);
    }
  }
  window.mountDropdowns=root=>root.querySelectorAll('select').forEach(enhance);
  window.mountDropdowns(document);
  new MutationObserver(changes=>{
    for(const change of changes)for(const node of change.addedNodes){
      if(node.nodeType!==1 || !node.isConnected)continue;
      if(node.matches('select'))enhance(node);
      else if(node.childElementCount)window.mountDropdowns(node);
    }
  }).observe(document.body,{childList:true,subtree:true});
})();
