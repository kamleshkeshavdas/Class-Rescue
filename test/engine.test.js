import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ORIGINAL_TIMETABLE,
  cloneTimetable,
  createInitialWorkspaceState,
} from '../shared/officialData.js';
import { parseDisruptionDeterministic } from '../shared/nlParser.js';
import {
  computeRecoveryPlans,
  runStressTest,
  generateNoticesForChanges,
  evaluateSafeUndo,
} from '../shared/scheduler.js';
import { validateTimetable } from '../shared/validator.js';

test('TEST 1: "Patil sir is on leave after 11"', () => {
  const parsed = parseDisruptionDeterministic('Patil sir is on leave after 11');
  assert.equal(parsed.ok, true);
  assert.equal(parsed.disruptions.length, 1);
  assert.equal(parsed.disruptions[0].resourceType, 'faculty');
  assert.equal(parsed.disruptions[0].resourceName, 'Patil');
  assert.equal(parsed.disruptions[0].startMin, 660); // 11:00 AM
  assert.equal(parsed.disruptions[0].endMin, 780);   // 1:00 PM

  const analysis = computeRecoveryPlans({
    currentTimetable: cloneTimetable(ORIGINAL_TIMETABLE),
    activeDisruptions: [],
    newDisruptions: parsed.disruptions,
  });

  // Only 11-12 SY-B DSA (L3) is affected; 10-11 SY-A DSA (L1) is preserved
  assert.equal(analysis.affectedLectures.length, 1);
  assert.equal(analysis.affectedLectures[0].id, 'L3');

  const sameTimePlans = analysis.plans.filter((p) => !p.hasUnresolved && !p.requiresTimeShiftApproval);
  const chosenFaculty = sameTimePlans.map((p) => p.changes[0].proposed.faculty);
  assert.ok(chosenFaculty.includes('Joshi'), 'Joshi must be eligible at 11-12');
  assert.ok(chosenFaculty.includes('Deshmukh'), 'Deshmukh must be eligible at 11-12');
  assert.ok(!chosenFaculty.includes('Kulkarni'), 'Kulkarni must NOT be eligible at 11-12');

  // Verify L1 (10-11 SY-A DSA) is untouched in the recommended plan
  const l1 = analysis.recommendedPlan.proposedTimetable.find((l) => l.id === 'L1');
  assert.equal(l1.faculty, 'Patil');
  assert.equal(l1.startMin, 600);
});

test('TEST 2: "Patil sir won\'t be there post 11" matches TEST 1', () => {
  const p1 = parseDisruptionDeterministic('Patil sir is on leave after 11');
  const p2 = parseDisruptionDeterministic("Patil sir won't be there post 11");
  assert.equal(p2.ok, true);
  assert.equal(p2.disruptions[0].resourceType, p1.disruptions[0].resourceType);
  assert.equal(p2.disruptions[0].resourceName, p1.disruptions[0].resourceName);
  assert.equal(p2.disruptions[0].startMin, p1.disruptions[0].startMin);
  assert.equal(p2.disruptions[0].endMin, p1.disruptions[0].endMin);
});

test('TEST 3: "Lab 2 PCs are down today"', () => {
  const parsed = parseDisruptionDeterministic('Lab 2 PCs are down today');
  assert.equal(parsed.ok, true);
  assert.equal(parsed.disruptions[0].resourceType, 'room');
  assert.equal(parsed.disruptions[0].resourceName, 'Lab 2');

  const analysis = computeRecoveryPlans({
    currentTimetable: cloneTimetable(ORIGINAL_TIMETABLE),
    activeDisruptions: [],
    newDisruptions: parsed.disruptions,
  });

  assert.equal(analysis.affectedLectures.length, 1);
  assert.equal(analysis.affectedLectures[0].id, 'L2');

  // Room 303 must NEVER be assigned to a Laboratory session
  for (const plan of analysis.plans) {
    const l2 = plan.proposedTimetable.find((l) => l.id === 'L2');
    if (l2.status !== 'unresolved') {
      assert.notEqual(l2.room, '303', 'Room 303 cannot host a lab');
    }
  }

  // No same-time replacement exists because Lab 1 is not free at 11-12
  assert.ok(analysis.noSameTimeReason);

  // Explicit 12-1 alternative using Lab 1 and Kulkarni is proposed
  const shiftedPlan = analysis.plans.find(
    (p) => p.requiresTimeShiftApproval && !p.hasUnresolved
  );
  assert.ok(shiftedPlan, 'Expected a 12-1 time-shift alternative using Lab 1');
  const l2Shifted = shiftedPlan.proposedTimetable.find((l) => l.id === 'L2');
  assert.equal(l2Shifted.startMin, 720);
  assert.equal(l2Shifted.endMin, 780);
  assert.equal(l2Shifted.room, 'Lab 1');
  assert.equal(l2Shifted.faculty, 'Kulkarni');
});

test('TEST 4: "Room 302 is unavailable from 11"', () => {
  const parsed = parseDisruptionDeterministic('Room 302 is unavailable from 11');
  assert.equal(parsed.ok, true);
  assert.equal(parsed.disruptions[0].resourceType, 'room');
  assert.equal(parsed.disruptions[0].resourceName, '302');
  assert.equal(parsed.disruptions[0].startMin, 660);

  const analysis = computeRecoveryPlans({
    currentTimetable: cloneTimetable(ORIGINAL_TIMETABLE),
    activeDisruptions: [],
    newDisruptions: parsed.disruptions,
  });

  // Both SY-B lectures (L3 at 11-12 and L4 at 12-1) are affected
  const ids = analysis.affectedLectures.map((l) => l.id).sort();
  assert.deepEqual(ids, ['L3', 'L4']);

  const top = analysis.recommendedPlan;
  assert.ok(top);
  assert.equal(top.hasUnresolved, false);
  assert.equal(top.metrics.newClashes, 0);
  assert.equal(top.proposedTimetable.find((l) => l.id === 'L3').room, '303');
  assert.equal(top.proposedTimetable.find((l) => l.id === 'L4').room, '303');
  assert.equal(top.validation.valid, true);
});

test('TEST 5: Consecutive disruption invalidating approved Joshi fix', () => {
  const p1 = parseDisruptionDeterministic('Patil sir is on leave after 11');
  const a1 = computeRecoveryPlans({
    currentTimetable: cloneTimetable(ORIGINAL_TIMETABLE),
    activeDisruptions: [],
    newDisruptions: p1.disruptions,
  });

  // Pick the plan that assigns Joshi for L3
  const joshiPlan = a1.plans.find((p) => p.changes[0]?.proposed?.faculty === 'Joshi');
  assert.ok(joshiPlan, 'Joshi plan must exist');

  // Second disruption: Joshi unavailable between 11 and 12
  const p2 = parseDisruptionDeterministic('Joshi is unavailable between 11 and 12');
  assert.equal(p2.ok, true);

  const a2 = computeRecoveryPlans({
    currentTimetable: joshiPlan.proposedTimetable,
    activeDisruptions: a1.allDisruptions,
    newDisruptions: p2.disruptions,
  });

  assert.equal(a2.invalidatedPreviousFixes.length, 1);
  assert.equal(a2.invalidatedPreviousFixes[0].previousFaculty, 'Joshi');

  // Deshmukh should be the replacement, and Patil disruption must remain active
  assert.equal(a2.recommendedPlan.hasUnresolved, false);
  assert.equal(a2.recommendedPlan.changes[0].proposed.faculty, 'Deshmukh');
  assert.ok(a2.allDisruptions.some((d) => d.resourceName === 'Patil'));
  assert.ok(a2.allDisruptions.some((d) => d.resourceName === 'Joshi'));
});

test('TEST 6: Patil, Joshi, and Deshmukh all unavailable at 11-12', () => {
  const parsed = parseDisruptionDeterministic(
    'Patil and Joshi and Deshmukh are unavailable from 11 to 12'
  );
  assert.equal(parsed.ok, true);
  assert.equal(parsed.disruptions.length, 3);

  const analysis = computeRecoveryPlans({
    currentTimetable: cloneTimetable(ORIGINAL_TIMETABLE),
    activeDisruptions: [],
    newDisruptions: parsed.disruptions,
  });

  const sameTimeValid = analysis.plans.filter(
    (p) => !p.hasUnresolved && !p.requiresTimeShiftApproval
  );
  assert.equal(sameTimeValid.length, 0, 'No same-time replacement exists');
  assert.ok(
    analysis.plans.some((p) => p.hasUnresolved),
    'Must explicitly offer unresolved state rather than inventing a teacher'
  );
});

test('TEST 7: Ambiguous input "Sir is absent" asks for clarification', () => {
  const parsed = parseDisruptionDeterministic('Sir is absent');
  assert.equal(parsed.ok, false);
  assert.equal(parsed.requiresClarification, true);
  assert.ok(parsed.clarificationQuestion.length > 0);
  assert.ok(parsed.clarificationOptions.length >= 4);
});

test('TEST 8: What-If simulation does not mutate live timetable', () => {
  const live = createInitialWorkspaceState('test-ws');
  const snapshot = structuredClone(live);
  const sim = structuredClone(live);

  const parsed = parseDisruptionDeterministic('Patil sir is on leave after 11');
  const analysis = computeRecoveryPlans({
    currentTimetable: sim.currentTimetable,
    activeDisruptions: sim.activeDisruptions,
    newDisruptions: parsed.disruptions,
  });
  sim.currentTimetable = analysis.recommendedPlan.proposedTimetable;

  // Discard sim -> live must be untouched
  assert.deepEqual(live.currentTimetable, snapshot.currentTimetable);
  assert.deepEqual(live.activeDisruptions, []);
});

test('TEST 9: One-click stress test reveals Deshmukh backup without mutating state', () => {
  const live = createInitialWorkspaceState('stress-ws');
  const snapshot = structuredClone(live);

  const parsed = parseDisruptionDeterministic('Patil sir is on leave after 11');
  const analysis = computeRecoveryPlans({
    currentTimetable: live.currentTimetable,
    activeDisruptions: live.activeDisruptions,
    newDisruptions: parsed.disruptions,
  });
  const joshiPlan = analysis.plans.find((p) => p.changes[0]?.proposed?.faculty === 'Joshi');
  assert.ok(joshiPlan);

  const st = runStressTest({
    currentTimetable: live.currentTimetable,
    activeDisruptions: live.activeDisruptions,
    newDisruptions: parsed.disruptions,
    target: joshiPlan.stressTestTarget,
  });

  assert.equal(st.statusLabel, 'Backup available');
  assert.equal(st.recommendedBackup.changes[0].proposed.faculty, 'Deshmukh');
  assert.deepEqual(live.currentTimetable, snapshot.currentTimetable);
});

test('TEST 10: Independent validator rejects teacher, class, and room collisions', () => {
  // Teacher clash: assign Kulkarni to L3 while teaching L2 at 11-12
  const facultyClash = cloneTimetable(ORIGINAL_TIMETABLE);
  facultyClash.find((l) => l.id === 'L3').faculty = 'Kulkarni';
  const v1 = validateTimetable(facultyClash, []);
  assert.equal(v1.valid, false);
  assert.equal(v1.checks.facultyClash, false);

  // Class clash: move L4 (SY-B) into 11-12 colliding with L3 (SY-B)
  const classClash = cloneTimetable(ORIGINAL_TIMETABLE);
  classClash.find((l) => l.id === 'L4').startMin = 660;
  classClash.find((l) => l.id === 'L4').endMin = 720;
  const v2 = validateTimetable(classClash, []);
  assert.equal(v2.valid, false);
  assert.equal(v2.checks.classClash, false);

  // Room clash: assign L3 to Lab 2 while L2 is in Lab 2 at 11-12
  const roomClash = cloneTimetable(ORIGINAL_TIMETABLE);
  roomClash.find((l) => l.id === 'L3').room = 'Lab 2';
  const v3 = validateTimetable(roomClash, []);
  assert.equal(v3.valid, false);
  assert.equal(v3.checks.roomClash, false);
  assert.equal(v3.checks.roomSuitability, false);
});

test('Student notices and safe undo behave correctly', () => {
  const state = createInitialWorkspaceState('notice-ws');
  const parsed = parseDisruptionDeterministic('Patil sir is on leave after 11');
  const analysis = computeRecoveryPlans({
    currentTimetable: state.currentTimetable,
    activeDisruptions: [],
    newDisruptions: parsed.disruptions,
  });
  const plan = analysis.recommendedPlan;
  const notices = generateNoticesForChanges(plan.changes);
  assert.equal(notices.length, 1);
  assert.ok(notices[0].text.includes('SY-B'));
  assert.ok(notices[0].text.includes('DSA'));

  state.recoveryHistory.push({
    id: 'H-1',
    previousTimetable: cloneTimetable(ORIGINAL_TIMETABLE),
    previousDisruptions: [],
    changes: plan.changes,
    summary: plan.label,
  });
  state.currentTimetable = plan.proposedTimetable;
  state.activeDisruptions = analysis.allDisruptions;

  const undo = evaluateSafeUndo(state);
  assert.equal(undo.allowed, true);
  assert.equal(undo.restoredTimetable.find((l) => l.id === 'L3').faculty, 'Patil');
});
