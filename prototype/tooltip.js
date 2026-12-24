'use strict';

(() => {
  const selector='[data-tip],button[aria-label],a[aria-label]';
  const tip=document.createElement('div');
  tip.id='egitTooltip';
  tip.popover='manual';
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
    if(tip.matches(':popover-open'))tip.hidePopover();
    tip.remove();
  }
  function position(){
    frame=0;
    if(!current)return;
    const rect=current.getBoundingClientRect();
    const x=point?.x ?? rect.left;
    const y=point?.y ?? rect.bottom;
    const width=tip.offsetWidth,height=tip.offsetHeight;
    const below=y+(point?19:6);
    const above=(point?y:rect.top)-height-8;
    tip.style.left=Math.max(6,Math.min(x+(point?12:0),innerWidth-width-6))+'px';
    tip.style.top=Math.max(6,below+height<=innerHeight-6?below:above)+'px';
  }
  function reveal(){
    if(!current?.isConnected || !current.getClientRects().length)return hide();
    let label=current.dataset.tip || current.getAttribute('aria-label');
    let detail=current.dataset.tipDetail;
    if(current.matches('.syncIcons button'))detail=window.syncTipDetail(current);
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
      small.textContent=detail;
      tip.append(small);
    }
    const root=current.getRootNode();
    (current.closest('dialog[open]') || root.body || root).append(tip);
    const described=current.getAttribute('aria-describedby');
    current.setAttribute('aria-describedby',described?described+' '+tip.id:tip.id);
    tip.showPopover();
    position();
  }
  function show(node,event){
    hide();
    current=node;
    point=event?{x:event.clientX,y:event.clientY}:null;
    if(point)timer=setTimeout(reveal,240);else reveal();
  }
  function target(e){
    return e.composedPath().find(node=>node.matches?.(selector));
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
      if(!frame && tip.matches(':popover-open'))frame=requestAnimationFrame(position);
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
    if(e.key==='Escape' && tip.matches(':popover-open'))e.stopPropagation();
    hide();
  },true);
  window.addEventListener('blur',hide);
  window.addEventListener('resize',hide);
})();
