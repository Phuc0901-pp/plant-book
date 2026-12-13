(function (root) {
  function filterUsersList(users, opts) {
    const cfg = opts || {};
    const group = cfg.group || 'all';
    const roleFilter = cfg.roleFilter || 'all';
    const farmFilter = cfg.farmFilter || 'all';
    const q = String(cfg.query || '').toLowerCase().trim();
    let filtered = Array.isArray(users) ? users : [];

    if (group === 'admin') {
      filtered = filtered.filter((u) => u.role === 'admin');
    } else if (group === 'pro') {
      filtered = filtered.filter((u) => u.role !== 'admin' && u.account_tier === 'pro');
    } else if (group === 'normal') {
      filtered = filtered.filter((u) => u.role !== 'admin' && u.account_tier !== 'pro');
    }

    if (roleFilter !== 'all') {
      if (roleFilter === 'admin') {
        filtered = filtered.filter((u) => u.role === 'admin');
      } else if (roleFilter === 'farm_owner') {
        filtered = filtered.filter((u) => u.role !== 'admin' && !u.parent_user_id && (u.sub_role === 'farm_owner' || !u.sub_role));
      } else {
        filtered = filtered.filter((u) => u.sub_role === roleFilter);
      }
    }

    if (farmFilter !== 'all') {
      filtered = filtered.filter((u) => u.farm_id == farmFilter);
    }

    if (q) {
      filtered = filtered.filter((u) =>
        (u.full_name || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.phone || '').toLowerCase().includes(q) ||
        (u.farm_name || '').toLowerCase().includes(q) ||
        (u.parent_user_name || '').toLowerCase().includes(q) ||
        (u.public_id || '').toLowerCase().includes(q) ||
        (`adm-${u.id}`).includes(q) ||
        (`usr-${u.id}`).includes(q)
      );
    }
    return filtered;
  }

  function buildUserHierarchyTree(users) {
    const userMap = new Map();
    (Array.isArray(users) ? users : []).forEach((u) => {
      if (!userMap.has(u.id)) userMap.set(u.id, { ...u, _children: [] });
    });

    const rootNodes = [];
    const processedIds = new Set();

    userMap.forEach((u) => {
      if (!u.parent_user_id || !userMap.has(u.parent_user_id)) {
        if (!processedIds.has(u.id)) {
          rootNodes.push(u);
          processedIds.add(u.id);
        }
      }
    });

    userMap.forEach((u) => {
      if (u.parent_user_id && userMap.has(u.parent_user_id)) {
        const parent = userMap.get(u.parent_user_id);
        if (!parent._children.some((c) => c.id === u.id)) {
          parent._children.push(u);
          processedIds.add(u.id);
        }
      }
    });

    const flattened = [];
    function traverse(node, depth, parentObj) {
      flattened.push({
        ...node,
        _depth: depth,
        _parentObj: parentObj,
        _hasChildren: Boolean(node._children && node._children.length > 0)
      });
      if (node._children && node._children.length > 0) {
        node._children.forEach((child) => traverse(child, depth + 1, node));
      }
    }

    rootNodes.sort((a, b) => {
      if (a.role === 'admin' && b.role !== 'admin') return -1;
      if (a.role !== 'admin' && b.role === 'admin') return 1;
      const aChildren = a._children ? a._children.length : 0;
      const bChildren = b._children ? b._children.length : 0;
      return bChildren - aChildren || a.id - b.id;
    });

    rootNodes.forEach((node) => traverse(node, 0, null));
    return flattened;
  }

  root.PBAdminUsersTree = {
    filterUsersList,
    buildUserHierarchyTree
  };
})(typeof window !== 'undefined' ? window : globalThis);
