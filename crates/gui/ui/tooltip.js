'use strict';

(() => {
  if (!globalThis.HTMLElement) return;
  const topLayer=typeof HTMLElement.prototype.showPopover==='function';
  const selector='[data-tip],button[aria-label],a[aria-label]';
  const tip=document.createElement('div');
  tip.id='egitTooltip';
  if(topLayer)tip.popover='manual';
  tip.setAttribute('role','tooltip');
  let current,timer,point,frame;

  // Shared catalog views can still emit title. Migrate before the browser paints.
  function convert(node){
    const text=node.getAttribute('title');
    if(text===null)return;
    node.dataset.tip=text;
    node.removeAttribute('title');
  }
  function watch(root){
    bind(root===document.body?document:root);
    root.querySelectorAll('[title]').forEach(convert);
    new MutationObserver(changes=>{
      if(current && (!current.isConnected || !current.getClientRects().length))hide();
      for(const change of changes){
        if(change.type==='attributes'){convert(change.target);continue;}
        for(const node of change.addedNodes){
          if(node.nodeType!==1 || node===tip || !node.isConnected)continue;
          if(node.hasAttribute('title'))convert(node);
          if(node.childElementCount)node.querySelectorAll('[title]').forEach(convert);
        }
      }
    }).observe(root,{subtree:true,childList:true,attributes:true,attributeFilter:['title']});
  }
  window.watchTooltips=watch;
  watch(document.body);

  function hide(){
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    frame=0;
    if(current){
      const ids=(current.getAttribute('aria-describedby')||'').split(/\s+/).filter(id=>id && id!==tip.id);
      if(ids.length)current.setAttribute('aria-describedby',ids.join(' '));
      else current.removeAttribute('aria-describedby');
    }
    current=null;
    if(topLayer && tip.matches(':popover-open'))tip.hidePopover();
    tip.remove();
  }
  function position(){
    frame=0;
    if(!current)return;
    const rect=current.getBoundingClientRect();
    const rtl=getComputedStyle(current).direction==='rtl';
    const x=point?.x ?? (rtl ? rect.right : rect.left);
    const y=point?.y ?? rect.bottom;
    const width=tip.offsetWidth,height=tip.offsetHeight;
    const below=y+(point?19:6);
    const above=(point?y:rect.top)-height-8;
    const left=rtl ? x-width-(point?12:0) : x+(point?12:0);
    tip.style.left=Math.max(6,Math.min(left,innerWidth-width-6))+'px';
    tip.style.top=Math.max(6,below+height<=innerHeight-6?below:above)+'px';
  }
  function reveal(){
    if(!current?.isConnected || !current.getClientRects().length)return hide();
    let label=current.dataset.tip || current.getAttribute('aria-label');
    let detail=current.dataset.tipDetail;
    if(current.matches('.syncIcons button'))detail=window.syncTipDetail?.(current) || detail;
    if(current.matches('[aria-expanded=true]') || !label)return hide();
    // A visible label is its own explanation. Check live dimensions on hover
    // because resizing a pane can clip a previously readable field.
    if(!detail && current.textContent?.trim()===label.trim()){
      const field=current.querySelector?.('.ell,.clip') || current;
      if(field.scrollWidth<=field.clientWidth && field.scrollHeight<=field.clientHeight)return hide();
    }
    if(current.matches('.repoFacts .ahead,.repoFacts .behind')){
      const split=label.match(/^(.+?) \((.+)\)$/);
      if(split){
        label=current.getAttribute('aria-label')||split[1];
        detail=split[2];
      }
    }
    tip.textContent=label;
    if(detail && detail!==label){
      const small=document.createElement('small');
      small.dir='auto';
      small.textContent=detail;
      tip.append(small);
    }
    const root=current.getRootNode();
    (current.closest('dialog[open]') || root.body || root).append(tip);
    const described=current.getAttribute('aria-describedby');
    current.setAttribute('aria-describedby',described?described+' '+tip.id:tip.id);
    if(topLayer)tip.showPopover();
    position();
  }
  function show(node,event){
    hide();
    current=node;
    point=event?{x:event.clientX,y:event.clientY}:null;
    // Focus can return to a trigger inside hidePopover(). Wait until that
    // transition completes before showing a second top-layer element.
    timer=setTimeout(reveal,point?240:0);
  }
  function target(e){
    // The path also contains Window, whose global matches() searches projects.
    return e.composedPath().find(node=>node.nodeType===1 && node.matches(selector));
  }
  function bind(root){
    root.addEventListener('pointerover',e=>{
      if(e.target.shadowRoot || e.pointerType==='touch'||e.buttons)return;
      const node=target(e);
      if(node && node!==current)show(node,e);
    },true);
    root.addEventListener('pointermove',e=>{
      if(!current || !point)return;
      point.x=e.clientX;
      point.y=e.clientY;
      if(!frame && tip.isConnected)frame=requestAnimationFrame(position);
    },true);
    root.addEventListener('pointerout',e=>{
      if(e.target.shadowRoot || !current)return;
      if(e.relatedTarget?.closest?.(selector)!==current)hide();
    },true);
    root.addEventListener('focusin',e=>{
      const node=target(e);
      if(!e.target.shadowRoot && node?.matches(':focus-visible'))show(node);
    },true);
    for(const name of ['focusout','pointerdown','scroll','close'])root.addEventListener(name,hide,true);
  }
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape' && tip.isConnected){
      e.preventDefault();
      e.stopPropagation();
    }
    hide();
  },true);
  window.addEventListener('blur',hide);
  window.addEventListener('resize',hide);
})();
