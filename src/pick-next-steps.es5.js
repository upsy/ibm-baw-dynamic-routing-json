/**
 * IBM Business Automation Workflow (BAW) — "Pick next steps" Server Script (ES5)
 * Companion to: https://dragosiatan.com/writing/ibm-baw-dynamic-routing
 *
 * Evaluates a pinned JSON route graph after each parallel multi-instance round,
 * supporting parallel splits, upstream join waiting, branch 'end', and case 'stop'.
 */
function pickNextSteps(state, caseData) {
  var route = typeof state.routeJson === 'string' ? JSON.parse(state.routeJson) : state.routeJson;
  var round = (state.round || 0) + 1;
  var done = state.done || {};
  var outcomes = state.outcomes || {};
  var log = state.log || [];
  var i, j;

  // First round: seed with the start step
  if (round === 1) {
    return {
      routeJson: state.routeJson,
      round: 1,
      steps: [route.start],
      done: done,
      outcomes: outcomes,
      stopped: false,
      log: log.concat([{ round: 1, fired: [route.start], reason: 'start' }])
    };
  }

  // Record outcomes of steps finished in the previous round
  var prevResults = state.lastResults || [];
  for (i = 0; i < prevResults.length; i++) {
    done[prevResults[i].step] = true;
    outcomes[prevResults[i].step] = prevResults[i].outcome;
  }

  function ruleMatches(rule, stepOutcome) {
    if (rule.otherwise) return false;
    if (rule.outcome && rule.outcome !== stepOutcome) return false;
    if (typeof rule.amountOver === 'number' && !(caseData.amount > rule.amountOver)) return false;
    if (rule.category && rule.category !== caseData.category) return false;
    return true;
  }

  function activeTargetsFrom(stepId) {
    var rules = route.steps[stepId] || [];
    var stepOutcome = outcomes[stepId];
    var matched = [];
    var otherwiseTargets = [];
    for (var k = 0; k < rules.length; k++) {
      var r = rules[k];
      if (r.otherwise) {
        otherwiseTargets.push(r.go);
      } else if (ruleMatches(r, stepOutcome)) {
        matched.push(r.go);
      }
    }
    return matched.length > 0 ? matched : otherwiseTargets;
  }

  // Check if any just-completed step fired 'stop' (BPMN Terminate semantics)
  for (i = 0; i < prevResults.length; i++) {
    var targets = activeTargetsFrom(prevResults[i].step);
    for (j = 0; j < targets.length; j++) {
      if (targets[j] === 'stop') {
        return {
          routeJson: state.routeJson,
          round: round,
          steps: [],
          done: done,
          outcomes: outcomes,
          stopped: true,
          log: log.concat([{ round: round, fired: [], reason: 'stopped by ' + prevResults[i].step }])
        };
      }
    }
  }

  // Collect candidate targets from all completed steps
  var candidateMap = {};
  var candidates = [];
  for (i = 0; i < prevResults.length; i++) {
    var nexts = activeTargetsFrom(prevResults[i].step);
    for (j = 0; j < nexts.length; j++) {
      var tgt = nexts[j];
      if (tgt !== 'end' && tgt !== 'stop' && !done[tgt] && !candidateMap[tgt]) {
        candidateMap[tgt] = true;
        candidates.push(tgt);
      }
    }
  }

  // Carry over any join step that was waiting in an earlier round
  var waiting = state.waiting || [];
  for (i = 0; i < waiting.length; i++) {
    if (!done[waiting[i]] && !candidateMap[waiting[i]]) {
      candidateMap[waiting[i]] = true;
      candidates.push(waiting[i]);
    }
  }

  // Determine which steps are still reachable from currently open/pending steps so joins wait
  function hasPendingUpstream(targetStep, readyIgnore) {
    // Check if any step that has already started a sibling branch can still reach targetStep
    var stepNames = Object.keys(route.steps);
    for (var s = 0; s < stepNames.length; s++) {
      var u = stepNames[s];
      if (done[u]) {
        // Already done — check if one of its chosen active targets is NOT done yet and can reach targetStep
        var chosen = activeTargetsFrom(u);
        for (var c = 0; c < chosen.length; c++) {
          var mid = chosen[c];
          if (mid !== 'end' && mid !== 'stop' && mid !== targetStep && !done[mid]) {
            if (canReach(mid, targetStep, {})) return true;
          }
        }
      }
    }
    return false;
  }

  function canReach(from, goal, seen) {
    if (from === goal) return true;
    if (seen[from] || from === 'end' || from === 'stop') return false;
    seen[from] = true;
    var rules = route.steps[from] || [];
    for (var r = 0; r < rules.length; r++) {
      if (canReach(rules[r].go, goal, seen)) return true;
    }
    return false;
  }

  var ready = [];
  var stillWaiting = [];
  for (i = 0; i < candidates.length; i++) {
    if (hasPendingUpstream(candidates[i])) {
      stillWaiting.push(candidates[i]);
    } else {
      ready.push(candidates[i]);
    }
  }

  return {
    routeJson: state.routeJson,
    round: round,
    steps: ready,
    waiting: stillWaiting,
    done: done,
    outcomes: outcomes,
    stopped: false,
    log: log.concat([{ round: round, fired: ready, waiting: stillWaiting }])
  };
}

export { pickNextSteps };
