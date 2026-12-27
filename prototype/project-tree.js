'use strict';

(() => {
  function normalize(path) {
    return path.replaceAll('\\', '/').replace(/^\/\/\?\//, '').replace(/\/+$/, '');
  }

  function key(path) {
    const value = normalize(path);
    return /^(?:[a-z]:|\/\/)/i.test(value) ? value.toLowerCase() : value;
  }

  // Every folder represents a workspace. A repository that contains other
  // repositories can be both a workspace and an entry in its own list.
  function tree(root, projects, folders = [], pinned = []) {
    const rules = window.catalogExclusions;
    if (rules) {
      projects = projects.filter(p => rules.allowed(root,p.path));
      folders = folders.filter(path => rules.allowed(root,path));
      pinned = pinned.filter(path => rules.allowed(root,path));
    }
    const folder = (name, path) => ({name, path, children: [], items: []});
    const base = normalize(root);
    const prefix = key(root);
    const top = folder(base.split('/').pop() || root, root);
    top.outside = [];
    const nodes = new Map([[prefix, top]]);
    const unique = new Map(projects.map(p => [key(p.path), p]));
    const separator = root.includes('\\') ? '\\' : '/';
    for (const [id, project] of unique) {
      if (!root || (id !== prefix && !id.startsWith(prefix + '/'))) {
        top.outside.push(project);
        continue;
      }
      top.items.push(project);
      const parts = normalize(project.path).slice(base.length + 1).split('/');
      let parent = top;
      let path = base;
      for (const part of parts.slice(0, -1)) {
        path += '/' + part;
        const k = key(path);
        if (!nodes.has(k)) {
          const child = folder(part, path.replaceAll('/', separator));
          parent.children.push(child);
          nodes.set(k, child);
        }
        parent = nodes.get(k);
        parent.items.push(project);
      }
    }
    // A filesystem-only folder is navigable, never a Git operation target.
    const anchors=new Set(pinned.map(key));
    // A checkout is a leaf for disk browsing. The first pass already built
    // all paths to nested repositories, including repositories inside a repo.
    function insideCheckout(id) {
      let parent = id;
      while (parent.length > prefix.length) {
        const slash = parent.lastIndexOf('/');
        if (slash < 0) break;
        parent = parent.slice(0, slash);
        if (unique.has(parent)) return true;
      }
      return false;
    }
    for (const dir of [...folders,...pinned.filter(p=>unique.has(key(p)))]) {
      const id = key(dir);
      if (!root || !id.startsWith(prefix + '/') || (!anchors.has(id) && (unique.has(id) || insideCheckout(id)))) continue;
      let parent = top;
      let path = base;
      for (const part of normalize(dir).slice(base.length + 1).split('/')) {
        path += '/' + part;
        const k = key(path);
        if (!nodes.has(k)) {
          const child = folder(part, path.replaceAll('/', separator));
          parent.children.push(child);
          nodes.set(k, child);
        }
        parent = nodes.get(k);
      }
    }
    const compare = new Intl.Collator(undefined, {numeric: true, sensitivity: 'base'});
    for (const [id, node] of nodes) {
      if (node !== top && unique.has(id)) node.items.unshift(unique.get(id));
      node.children.sort((a, b) => compare.compare(a.name, b.name));
    }
    return top;
  }

  // Keep the current folder's own repositories above every subgroup.
  // Sorting full paths would put a root repo under the previous folder's heading.
  window.projectSections = (root, items) => {
    const groups = new Map();
    const prefix = normalize(root);
    for (const project of items) {
      const path = normalize(project.path);
      const parent = path.slice(0, Math.max(0, path.lastIndexOf('/')));
      const label = root ? parent.slice(prefix.length + 1) : parent || '/';
      if (!groups.has(label)) groups.set(label, []);
      groups.get(label).push(project);
    }
    const compare = new Intl.Collator(undefined, {numeric:true});
    const rows = [];
    for (const folder of [...groups.keys()].sort(compare.compare)) {
      const entries = groups.get(folder).sort((a,b) => compare.compare(a.name, b.name));
      for (const project of entries) rows.push({folder, project});
    }
    return rows;
  };

  window.currentProjectGroup = (root, projects, path, selectedPath) => {
    const id = key(path);
    const selected = key(selectedPath || '');
    let group = tree(root, projects);
    while (true) {
      const next = group.children.find(child => {
        const prefix = key(child.path);
        return id === prefix || id.startsWith(prefix + '/');
      });
      if (!next) return group.items.some(p => key(p.path) === id) ? group : null;
      if (key(next.path) === selected) return next;
      group = next;
    }
  };

  // Refresh in place so active selections and running Git operations keep their identity.
  window.mergeDiscovered = (items, found) => {
    const index=new Map(items.map(item=>[key(item.path),item]));
    let changed=false;
    for(const entry of found) {
      const current=index.get(key(entry.path));
      if(!current) {
        items.push(entry);
        index.set(key(entry.path),entry);
        changed=true;
        continue;
      }
      if(entry.branch==='?' && entry.kind!=='repository') continue;
      for(const field of ['branch','kind','provider']) {
        if(current[field]===entry[field]) continue;
        current[field]=entry[field];
        changed=true;
      }
    }
    return changed;
  };
  window.repoGlyph = provider => ['github','gitlab','forgejo'].includes(provider) ? provider : 'repository';
  window.projectTree = tree;
  window.projectKey = key;
})();
