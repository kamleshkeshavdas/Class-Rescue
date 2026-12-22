/**
 * Independent deterministic timetable validator.
 * Verifies faculty clashes, class clashes, room clashes, room suitability (lab vs lecture),
 * official availability for replacements, and active disruption compliance.
 */

import {
  ORIGINAL_TIMETABLE,
  OFFICIAL_FREE_AVAILABILITY,
  ROOM_TYPE_MAP,
  FACULTY_LIST,
} from './officialData.js';
import { intervalsOverlap, intervalCovers, formatRange } from './timeUtils.js';

const ORIGINAL_BY_ID = Object.fromEntries(ORIGINAL_TIMETABLE.map((l) => [l.id, l]));

/**
 * Checks whether a resource (faculty or room) is blocked by any active disruption during [startMin, endMin).
 */
export function isResourceDisrupted(resourceType, resourceName, startMin, endMin, disruptions = []) {
  for (const d of disruptions) {
    if (d.resourceType === resourceType && d.resourceName === resourceName) {
      if (intervalsOverlap(d.startMin, d.endMin, startMin, endMin)) {
        return d;
      }
    }
  }
  return null;
}

/**
 * Checks whether a resource is eligible to be assigned to lecture `lecture` at [startMin, endMin).
 * Existing original assignment (same faculty/room AND same time interval) remains valid unless disrupted.
 * Any NEW assignment (different resource or different time) MUST be covered by OFFICIAL_FREE_AVAILABILITY.
 */
export function isOfficiallyAvailableForSlot(resourceType, resourceName, startMin, endMin, originalLecture = null) {
  if (originalLecture) {
    const isSameTime =
      originalLecture.startMin === startMin && originalLecture.endMin === endMin;
    const isSameResource =
      resourceType === 'faculty'
        ? originalLecture.faculty === resourceName
        : originalLecture.room === resourceName;
    if (isSameTime && isSameResource) {
      return true;
    }
  }

  const windows = OFFICIAL_FREE_AVAILABILITY[resourceType]?.[resourceName] || [];
  return windows.some((w) => intervalCovers(w.startMin, w.endMin, startMin, endMin));
}

/**
 * Validates room type suitability.
 * Laboratories MUST use a Laboratory room. Regular lectures should use Lecture rooms.
 */
export function isRoomSuitableForLecture(roomName, lectureType) {
  const roomType = ROOM_TYPE_MAP[roomName];
  if (!roomType) return false;
  if (lectureType === 'Laboratory') return roomType === 'Laboratory';
  return roomType === 'Lecture';
}

/**
 * Independently validates a complete timetable against all constraints and active disruptions.
 * Unresolved lectures (status === 'unresolved') are excluded from active occupancy clash checks
 * because they are not currently scheduled with an active conflicting assignment,
 * though they are reported in `unresolvedIds`.
 */
export function validateTimetable(timetable, activeDisruptions = [], originalTimetable = ORIGINAL_TIMETABLE) {
  const origMap = Object.fromEntries(originalTimetable.map((l) => [l.id, l]));
  const violations = [];
  const unresolvedIds = [];

  const scheduled = timetable.filter((l) => l.status !== 'unresolved');
  for (const l of timetable) {
    if (l.status === 'unresolved') unresolvedIds.push(l.id);
  }

  const checks = {
    facultyAvailability: true,
    facultyClash: true,
    classClash: true,
    roomAvailability: true,
    roomClash: true,
    roomSuitability: true,
    disruptionCompliance: true,
  };

  for (const l of scheduled) {
    const orig = origMap[l.id] || ORIGINAL_BY_ID[l.id] || null;

    // 1. Known faculty / room checks
    if (!FACULTY_LIST.includes(l.faculty)) {
      checks.facultyAvailability = false;
      violations.push({
        type: 'unknown_faculty',
        lectureId: l.id,
        message: `${l.id} (${l.className} ${l.subject}) is assigned to unknown faculty "${l.faculty}".`,
      });
    }

    if (!ROOM_TYPE_MAP[l.room]) {
      checks.roomAvailability = false;
      violations.push({
        type: 'unknown_room',
        lectureId: l.id,
        message: `${l.id} (${l.className} ${l.subject}) is assigned to unknown room "${l.room}".`,
      });
    }

    // 2. Room suitability (Lab must use a Lab)
    if (!isRoomSuitableForLecture(l.room, l.type)) {
      checks.roomSuitability = false;
      violations.push({
        type: 'room_suitability',
        lectureId: l.id,
        message: `${l.id} (${l.className} ${l.subject}, ${l.type}) cannot be assigned to ${l.room} (${ROOM_TYPE_MAP[l.room] || 'Unknown'}).`,
      });
    }

    // 3. Official availability for any changed assignment
    if (!isOfficiallyAvailableForSlot('faculty', l.faculty, l.startMin, l.endMin, orig)) {
      checks.facultyAvailability = false;
      violations.push({
        type: 'faculty_availability',
        lectureId: l.id,
        message: `${l.faculty} is not officially listed as free for ${l.id} (${formatRange(l.startMin, l.endMin)}).`,
      });
    }

    if (!isOfficiallyAvailableForSlot('room', l.room, l.startMin, l.endMin, orig)) {
      checks.roomAvailability = false;
      violations.push({
        type: 'room_availability',
        lectureId: l.id,
        message: `${l.room} is not officially listed as free for ${l.id} (${formatRange(l.startMin, l.endMin)}).`,
      });
    }

    // 4. Active disruption compliance
    const facDisruption = isResourceDisrupted('faculty', l.faculty, l.startMin, l.endMin, activeDisruptions);
    if (facDisruption) {
      checks.disruptionCompliance = false;
      violations.push({
        type: 'disruption_violation',
        lectureId: l.id,
        message: `${l.faculty} is reported unavailable (${formatRange(facDisruption.startMin, facDisruption.endMin)}) during ${l.id}.`,
      });
    }

    const roomDisruption = isResourceDisrupted('room', l.room, l.startMin, l.endMin, activeDisruptions);
    if (roomDisruption) {
      checks.disruptionCompliance = false;
      violations.push({
        type: 'disruption_violation',
        lectureId: l.id,
        message: `${l.room} is reported unavailable (${formatRange(roomDisruption.startMin, roomDisruption.endMin)}) during ${l.id}.`,
      });
    }
  }

  // 5. Pairwise clash checks: teacher, class, room
  for (let i = 0; i < scheduled.length; i++) {
    for (let j = i + 1; j < scheduled.length; j++) {
      const a = scheduled[i];
      const b = scheduled[j];
      if (!intervalsOverlap(a.startMin, a.endMin, b.startMin, b.endMin)) continue;

      if (a.faculty === b.faculty) {
        checks.facultyClash = false;
        violations.push({
          type: 'faculty_clash',
          lectureIds: [a.id, b.id],
          message: `Faculty clash: ${a.faculty} is assigned to both ${a.id} (${a.className} ${a.subject}) and ${b.id} (${b.className} ${b.subject}) at overlapping times.`,
        });
      }

      if (a.className === b.className) {
        checks.classClash = false;
        violations.push({
          type: 'class_clash',
          lectureIds: [a.id, b.id],
          message: `Class clash: ${a.className} has both ${a.id} (${a.subject}) and ${b.id} (${b.subject}) at overlapping times.`,
        });
      }

      if (a.room === b.room) {
        checks.roomClash = false;
        violations.push({
          type: 'room_clash',
          lectureIds: [a.id, b.id],
          message: `Room clash: ${a.room} is assigned to both ${a.id} (${a.className} ${a.subject}) and ${b.id} (${b.className} ${b.subject}) at overlapping times.`,
        });
      }
    }
  }

  return {
    valid: violations.length === 0,
    checks,
    violations,
    unresolvedIds,
    clashCount: violations.filter((v) =>
      ['faculty_clash', 'class_clash', 'room_clash'].includes(v.type)
    ).length,
  };
}
