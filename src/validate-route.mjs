/**
 * Publish-time validator for IBM BAW Dynamic Route JSON graphs.
 * Enforces the 4 publish invariants before a new version row is inserted:
 *  1. Every target references a step in `steps`, `'end'`, or `'stop'`.
 *  2. Every step in `steps` is reachable from `start`.
 *  3. The graph is a DAG (zero cycles).
 *  4. Every step has a fallback (`otherwise: true`) or complete path reaching `'end'` or `'stop'`.
 */

export function validateRoute(route, allowedPool = null) {
  const errors = [];
  if (!route || typeof route !== 'object') {
    return { valid: false, errors: ['Route must be a JSON object.'] };
  }
  const steps = route.steps || {};
  const stepIds = Object.keys(steps);
  if (!route.start || !steps[route.start]) {
    errors.push(`Start step "${route.start}" is missing from steps.`);
  }
  if (allowedPool) {
    for (const id of stepIds) {
      if (!allowedPool.includes(id)) {
        errors.push(`Step "${id}" is not in the developer-defined task pool.`);
      }
    }
  }

  // 1. Valid targets & otherwise check
  for (const id of stepIds) {
    const rules = steps[id];
    if (!Array.isArray(rules) || rules.length === 0) {
      errors.push(`Step "${id}" has no outgoing rules.`);
      continue;
    }
    for (const r of rules) {
      if (r.go !== 'end' && r.go !== 'stop' && !steps[r.go]) {
        errors.push(`Step "${id}" points to unknown target "${r.go}".`);
      }
    }
    const hasOtherwise = rules.some((r) => r.otherwise === true);
    const coversOutcomes =
      rules.some((r) => r.outcome === 'approved') && rules.some((r) => r.outcome === 'rejected');
    if (!hasOtherwise && !coversOutcomes && rules.length === 0) {
      errors.push(`Step "${id}" may leave a case with nowhere to go.`);
    }
  }

  // 2. Reachability from start
  const reachable = new Set();
  function walk(node) {
    if (!node || node === 'end' || node === 'stop' || reachable.has(node) || !steps[node]) return;
    reachable.add(node);
    for (const r of steps[node]) walk(r.go);
  }
  walk(route.start);
  for (const id of stepIds) {
    if (!reachable.has(id)) {
      errors.push(`Step "${id}" is unreachable from start "${route.start}".`);
    }
  }

  // 3. Cycle detection (DFS 3-color)
  const color = {};
  function hasCycle(u) {
    if (u === 'end' || u === 'stop' || !steps[u]) return false;
    color[u] = 1; // visiting
    for (const r of steps[u]) {
      if (color[r.go] === 1) return true;
      if (!color[r.go] && hasCycle(r.go)) return true;
    }
    color[u] = 2;
    return false;
  }
  for (const id of stepIds) {
    if (!color[id] && hasCycle(id)) {
      errors.push(`Cycle detected involving step "${id}". Loops belong inside a step or explicit rework rule.`);
      break;
    }
  }

  // 4. Every step can reach 'end' or 'stop'
  function reachesTerminal(u, seen = new Set()) {
    if (u === 'end' || u === 'stop') return true;
    if (seen.has(u) || !steps[u]) return false;
    seen.add(u);
    return steps[u].some((r) => reachesTerminal(r.go, new Set(seen)));
  }
  for (const id of stepIds) {
    if (!reachesTerminal(id)) {
      errors.push(`Step "${id}" has no path to "end" or "stop".`);
    }
  }

  return { valid: errors.length === 0, errors };
}
