/**
 * Minimum Disruption Recovery Engine for ClassRescue.
 * Deterministic constraint-based solver with:
 * - Complete candidate plan enumeration (backtracking across all affected lectures)
 * - Lexicographic ranking
 * - Explicit alternative-time rescheduling when no same-time replacement exists
 * - Independent full-timetable clash validation
 * - Dynamic decision explanations & rejected-candidate reasons
 * - Consecutive disruption handling & invalidated previous-fix detection
 * - One-click stress testing
 * - Safe undo with constraint revalidation
 * - Copy-ready student notice generation
 */

import {
  ORIGINAL_TIMETABLE,
  FACULTY_LIST,
  ROOM_CATALOG,
  ROOM_TYPE_MAP,
  OFFICIAL_FREE_AVAILABILITY,
  cloneTimetable,
  formatRoomDisplay,
} from './officialData.js';
import {
  ACADEMIC_PERIODS,
  intervalsOverlap,
  intervalCovers,
  formatRange,
  formatRangeNotice,
  formatRangeShort,
} from './timeUtils.js';
import {
  validateTimetable,
  isResourceDisrupted,
  isRoomSuitableForLecture,
  isOfficiallyAvailableForSlot,
} from './validator.js';

function makeDisruptionKey(d) {
  return `${d.resourceType}:${d.resourceName}:${d.startMin}-${d.endMin}`;
}

export function normalizeDisruptions(list = []) {
  const seen = new Set();
  const out = [];
  for (const d of list) {
    const key = makeDisruptionKey(d);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      id: d.id || `D-${key}`,
      resourceType: d.resourceType,
      resourceName: d.resourceName,
      startMin: d.startMin,
      endMin: d.endMin,
      scope: d.scope || 'range',
      disruptionReason: d.disruptionReason || 'Unavailable',
      rawInput: d.rawInput || '',
      createdAt: d.createdAt || new Date().toISOString(),
    });
  }
  return out;
}

/**
 * Finds lectures in `currentTimetable` that violate any disruption in `disruptions`.
 */
export function findAffectedLectures(currentTimetable, disruptions, originalTimetable = ORIGINAL_TIMETABLE) {
  const origMap = Object.fromEntries(originalTimetable.map((l) => [l.id, l]));
  const affected = [];

  for (const lec of currentTimetable) {
    if (lec.status === 'unresolved') {
      affected.push({
        lecture: lec,
        reasons: ['Previously unresolved'],
        facultyBlocked: Boolean(isResourceDisrupted('faculty', lec.faculty, lec.startMin, lec.endMin, disruptions)),
        roomBlocked: Boolean(isResourceDisrupted('room', lec.room, lec.startMin, lec.endMin, disruptions)),
        invalidatedPreviousFix: false,
      });
      continue;
    }

    const facHit = isResourceDisrupted('faculty', lec.faculty, lec.startMin, lec.endMin, disruptions);
    const roomHit = isResourceDisrupted('room', lec.room, lec.startMin, lec.endMin, disruptions);
    if (!facHit && !roomHit) continue;

    const orig = origMap[lec.id];
    const wasPreviouslyChanged =
      orig &&
      (lec.faculty !== orig.faculty ||
        lec.room !== orig.room ||
        lec.startMin !== orig.startMin ||
        lec.endMin !== orig.endMin ||
        lec.status === 'recovered');

    const reasons = [];
    if (facHit) reasons.push(`${lec.faculty} is unavailable (${formatRange(facHit.startMin, facHit.endMin)})`);
    if (roomHit) reasons.push(`${formatRoomDisplay(lec.room)} is unavailable (${formatRange(roomHit.startMin, roomHit.endMin)})`);

    affected.push({
      lecture: lec,
      reasons,
      facultyBlocked: Boolean(facHit),
      roomBlocked: Boolean(roomHit),
      invalidatedPreviousFix: Boolean(wasPreviouslyChanged),
    });
  }

  return affected;
}

/**
 * Evaluates why each non-selected faculty or room candidate was rejected for a single affected lecture.
 */
function buildRejectedReasons(lecture, currentTimetable, allDisruptions, originalLecture, selectedFaculty, selectedRoom, startMin, endMin, needsFacultyChange, needsRoomChange) {
  const rejected = [];

  if (needsFacultyChange) {
    for (const f of FACULTY_LIST) {
      if (f === selectedFaculty) continue;
      const dis = isResourceDisrupted('faculty', f, startMin, endMin, allDisruptions);
      if (dis) {
        rejected.push({ resourceType: 'faculty', name: f, reason: `Reported unavailable (${formatRange(dis.startMin, dis.endMin)})` });
        continue;
      }
      const busyWith = currentTimetable.find(
        (other) =>
          other.id !== lecture.id &&
          other.status !== 'unresolved' &&
          other.faculty === f &&
          intervalsOverlap(other.startMin, other.endMin, startMin, endMin)
      );
      if (busyWith) {
        rejected.push({ resourceType: 'faculty', name: f, reason: `Already teaching ${busyWith.className} ${busyWith.subject} (${formatRangeShort(busyWith.startMin, busyWith.endMin)})` });
        continue;
      }
      if (!isOfficiallyAvailableForSlot('faculty', f, startMin, endMin, originalLecture)) {
        const windows = OFFICIAL_FREE_AVAILABILITY.faculty[f] || [];
        if (windows.length === 0) {
          rejected.push({ resourceType: 'faculty', name: f, reason: 'No free period listed in official availability' });
        } else {
          const wText = windows.map((w) => formatRangeShort(w.startMin, w.endMin)).join(', ');
          rejected.push({ resourceType: 'faculty', name: f, reason: `Only officially free during ${wText}` });
        }
      }
    }
  }

  if (needsRoomChange) {
    for (const r of ROOM_CATALOG) {
      if (r.name === selectedRoom) continue;
      if (!isRoomSuitableForLecture(r.name, lecture.type)) {
        rejected.push({
          resourceType: 'room',
          name: r.label,
          reason:
            lecture.type === 'Laboratory'
              ? 'Not a laboratory (regular classroom cannot host a lab)'
              : 'Laboratory room reserved for lab sessions',
        });
        continue;
      }
      const dis = isResourceDisrupted('room', r.name, startMin, endMin, allDisruptions);
      if (dis) {
        rejected.push({ resourceType: 'room', name: r.label, reason: `Reported unavailable (${formatRange(dis.startMin, dis.endMin)})` });
        continue;
      }
      const busyWith = currentTimetable.find(
        (other) =>
          other.id !== lecture.id &&
          other.status !== 'unresolved' &&
          other.room === r.name &&
          intervalsOverlap(other.startMin, other.endMin, startMin, endMin)
      );
      if (busyWith) {
        rejected.push({ resourceType: 'room', name: r.label, reason: `Occupied by ${busyWith.className} ${busyWith.subject}` });
        continue;
      }
      if (!isOfficiallyAvailableForSlot('room', r.name, startMin, endMin, originalLecture)) {
        const windows = OFFICIAL_FREE_AVAILABILITY.room[r.name] || [];
        if (windows.length === 0) {
          rejected.push({ resourceType: 'room', name: r.label, reason: 'No free period listed in official availability' });
        } else {
          const wText = windows.map((w) => formatRangeShort(w.startMin, w.endMin)).join(', ');
          rejected.push({ resourceType: 'room', name: r.label, reason: `Only officially free during ${wText}` });
        }
      }
    }
  }

  return rejected;
}

/**
 * Generates feasible single-lecture assignments for an affected lecture.
 */
function generateOptionsForLecture(lecture, affectedInfo, unaffectedTimetable, allDisruptions, originalLecture) {
  const options = [];
  const duration = lecture.endMin - lecture.startMin;

  // 1. Same-period options (priority)
  const sameTimeFacultyCandidates = affectedInfo.facultyBlocked || lecture.status === 'unresolved'
    ? FACULTY_LIST.filter(
        (f) =>
          !isResourceDisrupted('faculty', f, lecture.startMin, lecture.endMin, allDisruptions) &&
          isOfficiallyAvailableForSlot('faculty', f, lecture.startMin, lecture.endMin, originalLecture)
      )
    : [lecture.faculty];

  const sameTimeRoomCandidates = affectedInfo.roomBlocked || lecture.status === 'unresolved'
    ? ROOM_CATALOG.map((r) => r.name).filter(
        (r) =>
          isRoomSuitableForLecture(r, lecture.type) &&
          !isResourceDisrupted('room', r, lecture.startMin, lecture.endMin, allDisruptions) &&
          isOfficiallyAvailableForSlot('room', r, lecture.startMin, lecture.endMin, originalLecture)
      )
    : [lecture.room];

  for (const f of sameTimeFacultyCandidates) {
    for (const r of sameTimeRoomCandidates) {
      // Check against unaffected lectures
      const clash = unaffectedTimetable.some(
        (u) =>
          intervalsOverlap(u.startMin, u.endMin, lecture.startMin, lecture.endMin) &&
          (u.faculty === f || u.room === r || u.className === lecture.className)
      );
      if (clash) continue;

      options.push({
        lectureId: lecture.id,
        kind: 'same_time',
        isTimeShift: false,
        startMin: lecture.startMin,
        endMin: lecture.endMin,
        timeLabel: formatRange(lecture.startMin, lecture.endMin),
        faculty: f,
        room: r,
        facultyChanged: f !== lecture.faculty,
        roomChanged: r !== lecture.room,
        timeChanged: false,
        status: 'recovered',
      });
    }
  }

  // 2. Alternative-time options (only evaluated when rescheduling preserves duration within academic periods)
  for (const period of ACADEMIC_PERIODS) {
    if (period.startMin === lecture.startMin && period.endMin === lecture.endMin) continue;
    if (period.endMin - period.startMin !== duration) continue;

    // Class must be free in unaffected timetable during the target period
    const classBusy = unaffectedTimetable.some(
      (u) => u.className === lecture.className && intervalsOverlap(u.startMin, u.endMin, period.startMin, period.endMin)
    );
    if (classBusy) continue;

    const altFaculty = FACULTY_LIST.filter(
      (f) =>
        !isResourceDisrupted('faculty', f, period.startMin, period.endMin, allDisruptions) &&
        isOfficiallyAvailableForSlot('faculty', f, period.startMin, period.endMin, originalLecture)
    );

    const altRooms = ROOM_CATALOG.map((r) => r.name).filter(
      (r) =>
        isRoomSuitableForLecture(r, lecture.type) &&
        !isResourceDisrupted('room', r, period.startMin, period.endMin, allDisruptions) &&
        isOfficiallyAvailableForSlot('room', r, period.startMin, period.endMin, originalLecture)
    );

    for (const f of altFaculty) {
      for (const r of altRooms) {
        const clash = unaffectedTimetable.some(
          (u) =>
            intervalsOverlap(u.startMin, u.endMin, period.startMin, period.endMin) &&
            (u.faculty === f || u.room === r || u.className === lecture.className)
        );
        if (clash) continue;

        options.push({
          lectureId: lecture.id,
          kind: 'rescheduled',
          isTimeShift: true,
          startMin: period.startMin,
          endMin: period.endMin,
          timeLabel: period.label,
          faculty: f,
          room: r,
          facultyChanged: f !== lecture.faculty,
          roomChanged: r !== lecture.room,
          timeChanged: true,
          status: 'recovered',
        });
      }
    }
  }

  // 3. Explicit unresolved fallback
  options.push({
    lectureId: lecture.id,
    kind: 'unresolved',
    isTimeShift: false,
    startMin: lecture.startMin,
    endMin: lecture.endMin,
    timeLabel: lecture.timeLabel,
    faculty: lecture.faculty,
    room: lecture.room,
    facultyChanged: false,
    roomChanged: false,
    timeChanged: false,
    status: 'unresolved',
  });

  return options;
}

function comparePlanMetrics(a, b) {
  // Lexicographic Minimum Disruption Ranking:
  // 1. Minimize unresolved lectures
  if (a.unresolvedLectures !== b.unresolvedLectures) return a.unresolvedLectures - b.unresolvedLectures;
  // 2. Minimize changed lecture times
  if (a.timeChanges !== b.timeChanges) return a.timeChanges - b.timeChanges;
  // 3. Minimize collateral changes to unaffected lectures
  if (a.collateralChanges !== b.collateralChanges) return a.collateralChanges - b.collateralChanges;
  // 4. Minimize broken previously approved valid fixes
  if (a.brokenApprovedFixes !== b.brokenApprovedFixes) return a.brokenApprovedFixes - b.brokenApprovedFixes;
  // 5. Minimize unnecessary faculty & room changes
  const aResChanges = a.facultyChanges + a.roomChanges;
  const bResChanges = b.facultyChanges + b.roomChanges;
  if (aResChanges !== bResChanges) return aResChanges - bResChanges;
  // 6. Prefer plans preserving more remaining eligible backups
  return b.remainingBackups - a.remainingBackups;
}

function countRemainingBackupsForPlan(planAssignments, affectedMap, unaffectedTimetable, allDisruptions, originalMap) {
  let count = 0;
  for (const asgn of planAssignments) {
    if (asgn.status === 'unresolved') continue;
    const info = affectedMap[asgn.lectureId];
    if (!info) continue;
    const orig = originalMap[asgn.lectureId];
    // Other assigned lectures in this plan occupy their chosen slots
    const others = [
      ...unaffectedTimetable,
      ...planAssignments
        .filter((p) => p.lectureId !== asgn.lectureId && p.status !== 'unresolved')
        .map((p) => ({
          id: p.lectureId,
          className: affectedMap[p.lectureId].lecture.className,
          startMin: p.startMin,
          endMin: p.endMin,
          faculty: p.faculty,
          room: p.room,
          status: 'recovered',
        })),
    ];

    if (asgn.facultyChanged) {
      for (const f of FACULTY_LIST) {
        if (f === asgn.faculty) continue;
        if (isResourceDisrupted('faculty', f, asgn.startMin, asgn.endMin, allDisruptions)) continue;
        if (!isOfficiallyAvailableForSlot('faculty', f, asgn.startMin, asgn.endMin, orig)) continue;
        const busy = others.some(
          (o) => o.faculty === f && intervalsOverlap(o.startMin, o.endMin, asgn.startMin, asgn.endMin)
        );
        if (!busy) count++;
      }
    }
    if (asgn.roomChanged) {
      for (const r of ROOM_CATALOG) {
        if (r.name === asgn.room) continue;
        if (!isRoomSuitableForLecture(r.name, info.lecture.type)) continue;
        if (isResourceDisrupted('room', r.name, asgn.startMin, asgn.endMin, allDisruptions)) continue;
        if (!isOfficiallyAvailableForSlot('room', r.name, asgn.startMin, asgn.endMin, orig)) continue;
        const busy = others.some(
          (o) => o.room === r.name && intervalsOverlap(o.startMin, o.endMin, asgn.startMin, asgn.endMin)
        );
        if (!busy) count++;
      }
    }
  }
  return count;
}

/**
 * Generates and ranks feasible recovery plans for a set of new disruptions applied on top of
 * `currentTimetable` and `activeDisruptions`.
 */
export function computeRecoveryPlans({
  currentTimetable,
  activeDisruptions = [],
  newDisruptions = [],
  originalTimetable = ORIGINAL_TIMETABLE,
}) {
  const normalizedNew = normalizeDisruptions(newDisruptions);
  const existingKeys = new Set(activeDisruptions.map(makeDisruptionKey));
  const duplicateDisruptions = normalizedNew.filter((d) => existingKeys.has(makeDisruptionKey(d)));
  const allDisruptions = normalizeDisruptions([...activeDisruptions, ...normalizedNew]);

  const origMap = Object.fromEntries(originalTimetable.map((l) => [l.id, l]));
  const affectedInfos = findAffectedLectures(currentTimetable, allDisruptions, originalTimetable);
  const affectedIds = new Set(affectedInfos.map((a) => a.lecture.id));
  const affectedMap = Object.fromEntries(affectedInfos.map((a) => [a.lecture.id, a]));
  const unaffectedTimetable = currentTimetable.filter((l) => !affectedIds.has(l.id) && l.status !== 'unresolved');

  const invalidatedPreviousFixes = affectedInfos
    .filter((a) => a.invalidatedPreviousFix)
    .map((a) => ({
      lectureId: a.lecture.id,
      className: a.lecture.className,
      subject: a.lecture.subject,
      timeLabel: a.lecture.timeLabel,
      previousFaculty: a.lecture.faculty,
      previousRoom: a.lecture.room,
      reasons: a.reasons,
    }));

  // No lectures affected -> disruption is still recorded for future scheduling checks
  if (affectedInfos.length === 0) {
    const validation = validateTimetable(currentTimetable, allDisruptions, originalTimetable);
    return {
      hasAffectedLectures: false,
      affectedLectures: [],
      invalidatedPreviousFixes: [],
      duplicateDisruptions,
      allDisruptions,
      newDisruptions: normalizedNew,
      plans: [],
      recommendedPlan: null,
      noSameTimeReason: null,
      currentValidation: validation,
      summary: {
        affectedLectures: 0,
        recoveredLectures: 0,
        unresolvedLectures: 0,
        timeChanges: 0,
        facultyChanges: 0,
        roomChanges: 0,
        newClashes: 0,
        remainingBackups: 0,
      },
    };
  }

  // Generate per-lecture options
  const perLectureOptions = affectedInfos.map((info) => ({
    info,
    options: generateOptionsForLecture(
      info.lecture,
      info,
      unaffectedTimetable,
      allDisruptions,
      origMap[info.lecture.id]
    ),
  }));

  // Check if any affected lecture lacks a same-time valid replacement
  const sameTimeMissing = [];
  for (const entry of perLectureOptions) {
    const hasSameTime = entry.options.some((o) => o.kind === 'same_time');
    if (!hasSameTime) {
      const lec = entry.info.lecture;
      sameTimeMissing.push(
        `No valid same-time replacement exists for ${lec.className} ${lec.subject} (${formatRange(lec.startMin, lec.endMin)}).`
      );
    }
  }

  // Bounded backtracking enumeration across all affected lectures
  const rawPlans = [];
  const MAX_PLANS = 40;

  function backtrack(idx, chosen) {
    if (rawPlans.length >= MAX_PLANS) return;
    if (idx === perLectureOptions.length) {
      rawPlans.push([...chosen]);
      return;
    }

    const { info, options } = perLectureOptions[idx];
    for (const opt of options) {
      if (opt.status !== 'unresolved') {
        // Mutual compatibility check with previously chosen affected lectures
        const conflict = chosen.some((prev) => {
          if (prev.status === 'unresolved') return false;
          if (!intervalsOverlap(prev.startMin, prev.endMin, opt.startMin, opt.endMin)) return false;
          const prevClass = affectedMap[prev.lectureId].lecture.className;
          return (
            prev.faculty === opt.faculty ||
            prev.room === opt.room ||
            prevClass === info.lecture.className
          );
        });
        if (conflict) continue;
      }

      chosen.push(opt);
      backtrack(idx + 1, chosen);
      chosen.pop();
    }
  }

  backtrack(0, []);

  // Build full candidate plans, validate independently, and compute metrics
  const plans = [];
  for (let i = 0; i < rawPlans.length; i++) {
    const assignments = rawPlans[i];
    const proposedTimetable = cloneTimetable(currentTimetable).map((lec) => {
      const asgn = assignments.find((a) => a.lectureId === lec.id);
      if (!asgn) return lec;
      if (asgn.status === 'unresolved') {
        return {
          ...lec,
          status: 'unresolved',
          unresolvedReason: affectedMap[lec.id].reasons.join('; '),
        };
      }
      return {
        ...lec,
        startMin: asgn.startMin,
        endMin: asgn.endMin,
        timeLabel: asgn.timeLabel,
        faculty: asgn.faculty,
        room: asgn.room,
        status: 'recovered',
        unresolvedReason: null,
      };
    });

    const validation = validateTimetable(proposedTimetable, allDisruptions, originalTimetable);
    // Reject any plan that introduces hard constraint violations
    if (!validation.valid) continue;

    const unresolvedCount = assignments.filter((a) => a.status === 'unresolved').length;
    const recoveredCount = assignments.length - unresolvedCount;
    const timeChanges = assignments.filter((a) => a.timeChanged).length;
    const facultyChanges = assignments.filter((a) => a.facultyChanged).length;
    const roomChanges = assignments.filter((a) => a.roomChanged).length;
    const remainingBackups = countRemainingBackupsForPlan(
      assignments,
      affectedMap,
      unaffectedTimetable,
      allDisruptions,
      origMap
    );

    const changes = assignments.map((asgn) => {
      const prev = affectedMap[asgn.lectureId].lecture;
      const info = affectedMap[asgn.lectureId];
      const orig = origMap[asgn.lectureId];
      const rejected = buildRejectedReasons(
        prev,
        currentTimetable,
        allDisruptions,
        orig,
        asgn.faculty,
        asgn.room,
        asgn.startMin,
        asgn.endMin,
        info.facultyBlocked || asgn.facultyChanged,
        info.roomBlocked || asgn.roomChanged
      );

      let reasonText = '';
      if (asgn.status === 'unresolved') {
        reasonText = `No valid replacement available under current constraints.`;
      } else if (asgn.timeChanged) {
        reasonText = `Moved to ${asgn.timeLabel} with ${asgn.faculty} in ${formatRoomDisplay(asgn.room)} because no same-time replacement exists.`;
      } else if (asgn.facultyChanged && asgn.roomChanged) {
        reasonText = `${asgn.faculty} and ${formatRoomDisplay(asgn.room)} are both officially free during ${asgn.timeLabel}.`;
      } else if (asgn.facultyChanged) {
        reasonText = `${asgn.faculty} is officially free during ${asgn.timeLabel} with no clashes.`;
      } else if (asgn.roomChanged) {
        reasonText = `${formatRoomDisplay(asgn.room)} is officially free and suitable for ${prev.type} during ${asgn.timeLabel}.`;
      } else {
        reasonText = `Retained original assignment.`;
      }

      return {
        lectureId: prev.id,
        className: prev.className,
        subject: prev.subject,
        type: prev.type,
        previous: {
          startMin: prev.startMin,
          endMin: prev.endMin,
          timeLabel: prev.timeLabel,
          faculty: prev.faculty,
          room: prev.room,
        },
        proposed: {
          startMin: asgn.startMin,
          endMin: asgn.endMin,
          timeLabel: asgn.timeLabel,
          faculty: asgn.faculty,
          room: asgn.room,
          status: asgn.status,
        },
        facultyChanged: asgn.facultyChanged,
        roomChanged: asgn.roomChanged,
        timeChanged: asgn.timeChanged,
        status: asgn.status,
        reason: reasonText,
        rejectedCandidates: rejected,
      };
    });

    plans.push({
      id: `PLAN-${i + 1}`,
      assignments,
      changes,
      proposedTimetable,
      validation,
      metrics: {
        affectedLectures: affectedInfos.length,
        recoveredLectures: recoveredCount,
        unresolvedLectures: unresolvedCount,
        timeChanges,
        facultyChanges,
        roomChanges,
        collateralChanges: 0,
        brokenApprovedFixes: 0,
        newClashes: validation.clashCount,
        remainingBackups,
      },
      requiresTimeShiftApproval: timeChanges > 0,
      hasUnresolved: unresolvedCount > 0,
      isEquivalentToTop: false,
      label: buildPlanLabel(changes),
      summary: buildPlanSummary(changes, timeChanges > 0, unresolvedCount),
      stressTestTarget: pickStressTestTarget(changes),
    });
  }

  plans.sort((a, b) => comparePlanMetrics(a.metrics, b.metrics));

  // Mark equivalent alternatives (same core disruption metrics as top plan)
  if (plans.length > 0) {
    const top = plans[0];
    for (let i = 0; i < plans.length; i++) {
      const p = plans[i];
      p.rank = i + 1;
      const sameTier =
        p.metrics.unresolvedLectures === top.metrics.unresolvedLectures &&
        p.metrics.timeChanges === top.metrics.timeChanges &&
        p.metrics.facultyChanges + p.metrics.roomChanges ===
          top.metrics.facultyChanges + top.metrics.roomChanges;
      p.isEquivalentToTop = i > 0 && sameTier;
      if (i === 0) {
        p.badge = p.hasUnresolved
          ? 'Unresolved'
          : p.requiresTimeShiftApproval
          ? 'Time-shift option'
          : 'Recommended';
      } else if (p.isEquivalentToTop) {
        p.badge = 'Equivalent choice';
      } else if (p.hasUnresolved) {
        p.badge = 'Keep unresolved';
      } else if (p.requiresTimeShiftApproval) {
        p.badge = 'Alternative time';
      } else {
        p.badge = 'Alternative';
      }
    }
  }

  // Filter out clutter if we have many duplicate plans: keep top 6 useful options,
  // always ensuring an unresolved option is accessible if the top plan is a time shift.
  const curated = [];
  for (const p of plans) {
    if (curated.length < 6) {
      curated.push(p);
    } else if (p.hasUnresolved && !curated.some((c) => c.hasUnresolved)) {
      curated.push(p);
    }
  }

  return {
    hasAffectedLectures: true,
    affectedLectures: affectedInfos.map((a) => ({
      id: a.lecture.id,
      className: a.lecture.className,
      subject: a.lecture.subject,
      timeLabel: a.lecture.timeLabel,
      startMin: a.lecture.startMin,
      endMin: a.lecture.endMin,
      faculty: a.lecture.faculty,
      room: a.lecture.room,
      type: a.lecture.type,
      reasons: a.reasons,
      invalidatedPreviousFix: a.invalidatedPreviousFix,
    })),
    invalidatedPreviousFixes,
    duplicateDisruptions,
    allDisruptions,
    newDisruptions: normalizedNew,
    plans: curated,
    recommendedPlan: curated[0] || null,
    noSameTimeReason: sameTimeMissing.length > 0 ? sameTimeMissing.join(' ') : null,
  };
}

function buildPlanLabel(changes) {
  const recovered = changes.filter((c) => c.status !== 'unresolved');
  if (recovered.length === 0) return 'Mark affected session unresolved';
  return recovered
    .map((c) => {
      if (c.timeChanged) {
        return `Move ${c.className} ${c.subject} to ${formatRangeShort(c.proposed.startMin, c.proposed.endMin)} (${c.proposed.faculty}, ${formatRoomDisplay(c.proposed.room)})`;
      }
      const parts = [];
      if (c.facultyChanged) parts.push(`${c.proposed.faculty}`);
      if (c.roomChanged) parts.push(`${formatRoomDisplay(c.proposed.room)}`);
      return `${c.className} ${c.subject} → ${parts.join(' · ') || 'Retain'}`;
    })
    .join('; ');
}

function buildPlanSummary(changes, hasTimeShift, unresolvedCount) {
  if (unresolvedCount === changes.length) {
    return 'No valid replacement found under active constraints.';
  }
  if (hasTimeShift) {
    return 'Requires moving a session to another free period with coordinator approval.';
  }
  if (unresolvedCount > 0) {
    return `Recovers ${changes.length - unresolvedCount} of ${changes.length} affected session(s); ${unresolvedCount} remain unresolved.`;
  }
  return 'Zero clashes, keeps original lecture times, and respects all active disruptions.';
}

function pickStressTestTarget(changes) {
  // Prefer testing a newly assigned faculty replacement first, then a room replacement
  for (const c of changes) {
    if (c.status !== 'unresolved' && c.facultyChanged) {
      return {
        resourceType: 'faculty',
        resourceName: c.proposed.faculty,
        startMin: c.proposed.startMin,
        endMin: c.proposed.endMin,
        label: `What if ${c.proposed.faculty} is also unavailable?`,
      };
    }
  }
  for (const c of changes) {
    if (c.status !== 'unresolved' && c.roomChanged) {
      return {
        resourceType: 'room',
        resourceName: c.proposed.room,
        startMin: c.proposed.startMin,
        endMin: c.proposed.endMin,
        label: `What if ${formatRoomDisplay(c.proposed.room)} is also unavailable?`,
      };
    }
  }
  return null;
}

/**
 * One-click stress test: adds a hypothetical disruption for the selected replacement
 * and re-runs the real solver without modifying live state.
 */
export function runStressTest({
  currentTimetable,
  activeDisruptions = [],
  newDisruptions = [],
  target,
  originalTimetable = ORIGINAL_TIMETABLE,
}) {
  if (!target) return null;

  const hypothetical = {
    resourceType: target.resourceType,
    resourceName: target.resourceName,
    startMin: target.startMin,
    endMin: target.endMin,
    scope: 'range',
    disruptionReason: 'Hypothetical stress test',
    rawInput: `What if ${target.resourceType === 'room' ? formatRoomDisplay(target.resourceName) : target.resourceName} is unavailable between ${formatRangeShort(target.startMin, target.endMin)}?`,
  };

  const combined = normalizeDisruptions([...activeDisruptions, ...newDisruptions, hypothetical]);
  const result = computeRecoveryPlans({
    currentTimetable,
    activeDisruptions: combined,
    newDisruptions: [],
    originalTimetable,
  });

  const best = result.recommendedPlan;
  const validSameTimeAlternatives = result.plans.filter(
    (p) => !p.hasUnresolved && !p.requiresTimeShiftApproval
  );

  let statusLabel = 'Unresolved';
  if (best && !best.hasUnresolved && !best.requiresTimeShiftApproval) {
    statusLabel = 'Backup available';
  } else if (best && !best.hasUnresolved && best.requiresTimeShiftApproval) {
    statusLabel = 'No further backup';
  } else {
    statusLabel = 'Unresolved';
  }

  return {
    testedDisruption: hypothetical,
    statusLabel,
    remainingSameTimeOptions: validSameTimeAlternatives.length,
    recommendedBackup: best,
    noSameTimeReason: result.noSameTimeReason,
    plans: result.plans,
  };
}

/**
 * Generates concise, copy-ready student notices for approved timetable changes.
 */
export function generateNoticesForChanges(changes = []) {
  const timestamp = new Date().toISOString();
  return changes.map((c, idx) => {
    let text = '';
    const originalRange = formatRangeNotice(c.previous.startMin, c.previous.endMin);
    if (c.status === 'unresolved') {
      text = `${c.className}: Arrangements for today's ${c.subject} ${c.type === 'Laboratory' ? 'lab' : 'lecture'} (${originalRange}) are currently pending. An update will follow shortly.`;
    } else if (c.timeChanged) {
      const newRange = formatRangeNotice(c.proposed.startMin, c.proposed.endMin);
      text = `${c.className}: Today's ${c.subject} ${c.type === 'Laboratory' ? 'lab' : 'lecture'} has been moved from ${originalRange} to ${newRange} in ${formatRoomDisplay(c.proposed.room)} with Prof. ${c.proposed.faculty}.`;
    } else if (c.facultyChanged && c.roomChanged) {
      text = `${c.className}: Today's ${c.subject} ${c.type === 'Laboratory' ? 'lab' : 'lecture'} from ${originalRange} will be conducted by Prof. ${c.proposed.faculty} in ${formatRoomDisplay(c.proposed.room)}.`;
    } else if (c.facultyChanged) {
      text = `${c.className}: Today's ${c.subject} ${c.type === 'Laboratory' ? 'lab' : 'lecture'} from ${originalRange} will be conducted by Prof. ${c.proposed.faculty} in ${formatRoomDisplay(c.proposed.room)}.`;
    } else if (c.roomChanged) {
      text = `${c.className}: Today's ${c.subject} ${c.type === 'Laboratory' ? 'lab' : 'lecture'} from ${originalRange} by Prof. ${c.proposed.faculty} has been shifted to ${formatRoomDisplay(c.proposed.room)}.`;
    } else {
      text = `${c.className}: Today's ${c.subject} ${c.type === 'Laboratory' ? 'lab' : 'lecture'} will proceed as scheduled from ${originalRange} with Prof. ${c.proposed.faculty} in ${formatRoomDisplay(c.proposed.room)}.`;
    }

    return {
      id: `N-${Date.now()}-${idx}`,
      lectureId: c.lectureId,
      className: c.className,
      subject: c.subject,
      status: c.status,
      text,
      createdAt: timestamp,
    };
  });
}

/**
 * Safely attempts to undo the most recent recovery change.
 * Never restores an assignment that violates an active disruption or introduces a clash.
 */
export function evaluateSafeUndo(state) {
  if (!state.recoveryHistory || state.recoveryHistory.length === 0) {
    return { allowed: false, reason: 'No approved recovery changes to undo.' };
  }

  const lastEntry = state.recoveryHistory[state.recoveryHistory.length - 1];
  const candidateTimetable = cloneTimetable(lastEntry.previousTimetable);
  const remainingDisruptions = lastEntry.previousDisruptions || [];

  const validation = validateTimetable(
    candidateTimetable,
    remainingDisruptions,
    state.originalTimetable
  );

  if (!validation.valid) {
    return {
      allowed: false,
      reason: `Cannot safely undo: ${validation.violations[0].message}`,
      violations: validation.violations,
    };
  }

  return {
    allowed: true,
    restoredTimetable: candidateTimetable,
    restoredDisruptions: remainingDisruptions,
    undoneEntry: lastEntry,
  };
}
