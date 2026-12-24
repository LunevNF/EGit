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
  function tree(root, projects) {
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

  window.projectTree = tree;
  window.projectKey = key;
})();
