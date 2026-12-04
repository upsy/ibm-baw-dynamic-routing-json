import assert from 'node:assert/strict';
import { validateRoute } from '../src/validate-route.mjs';
import { pickNextSteps } from '../src/pick-next-steps.es5.js';

const routeV4 = {
  route: 'purchase-request',
  version: 4,
  start: 'manager-approval',
  steps: {
    'manager-approval': [
      { outcome: 'rejected', go: 'stop' },
      { outcome: 'approved', amountOver: 10000, go: 'finance-approval' },
      { outcome: 'approved', category: 'software', go: 'it-security' },
      { otherwise: true, go: 'place-order' },
    ],
    'finance-approval': [
      { outcome: 'rejected', go: 'stop' },
      { otherwise: true, go: 'place-order' },
    ],
    'it-security': [
      { outcome: 'rejected', go: 'stop' },
      { otherwise: true, go: 'place-order' },
    ],
    'place-order': [{ otherwise: true, go: 'end' }],
  },
};

// Test 1: Valid v4 graph passes publish checks
const checkOk = validateRoute(routeV4, [
  'manager-approval',
  'finance-approval',
  'it-security',
  'place-order',
]);
assert.equal(checkOk.valid, true, `Expected valid route, got: ${checkOk.errors.join('; ')}`);

// Test 2: Cycle & unreachable step are rejected at publish time
const cyclicRoute = {
  route: 'bad',
  version: 1,
  start: 'a',
  steps: {
    a: [{ otherwise: true, go: 'b' }],
    b: [{ otherwise: true, go: 'a' }],
    orphan: [{ otherwise: true, go: 'end' }],
  },
};
const checkBad = validateRoute(cyclicRoute);
assert.equal(checkBad.valid, false);
assert.ok(checkBad.errors.some((e) => e.includes('unreachable')));
assert.ok(checkBad.errors.some((e) => e.includes('Cycle')));

// Test 3: €18,400 software order runs Finance & IT Security in parallel, waits at join, then runs Place order
let state = { routeJson: routeV4 };
const caseData = { amount: 18400, category: 'software' };

// Round 1 -> Manager approval
state = pickNextSteps(state, caseData);
assert.deepEqual(state.steps, ['manager-approval']);

// Round 2 -> Manager approves -> BOTH Finance & IT Security open in parallel!
state.lastResults = [{ step: 'manager-approval', outcome: 'approved' }];
state = pickNextSteps(state, caseData);
assert.deepEqual(state.steps, ['finance-approval', 'it-security']);

// Round 3a -> Suppose IT Security Rejects while Finance Approves -> Stop drops Place order!
const rejectBranchState = pickNextSteps(
  {
    ...state,
    done: { ...state.done },
    outcomes: { ...state.outcomes },
    lastResults: [
      { step: 'finance-approval', outcome: 'approved' },
      { step: 'it-security', outcome: 'rejected' },
    ],
  },
  caseData
);
assert.equal(rejectBranchState.stopped, true);
assert.deepEqual(rejectBranchState.steps, []);

// Round 3b -> Both Finance & IT Security Approve -> Place order fires!
state.lastResults = [
  { step: 'finance-approval', outcome: 'approved' },
  { step: 'it-security', outcome: 'approved' },
];
state = pickNextSteps(state, caseData);
assert.equal(state.stopped, false);
assert.deepEqual(state.steps, ['place-order']);

// Round 4 -> Place order completes -> End (empty steps)
state.lastResults = [{ step: 'place-order', outcome: 'done' }];
state = pickNextSteps(state, caseData);
assert.deepEqual(state.steps, []);

console.log('All 5 dynamic routing validator & parallel runtime assertions passed ✓');
