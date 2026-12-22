/**
 * Exact official ClassRescue dataset.
 * Do NOT invent extra teachers, classes, rooms, or unlisted free availability.
 */

import { DAY_START_MIN, DAY_END_MIN, ACADEMIC_PERIODS } from './timeUtils.js';

export const CLASSES = Object.freeze(['SY-A', 'SY-B']);

export const FACULTY_LIST = Object.freeze(['Patil', 'Kulkarni', 'Joshi', 'Deshmukh']);

export const ROOM_CATALOG = Object.freeze([
  { name: '301', label: 'Room 301', type: 'Lecture' },
  { name: '302', label: 'Room 302', type: 'Lecture' },
  { name: '303', label: 'Room 303', type: 'Lecture' },
  { name: 'Lab 1', label: 'Lab 1', type: 'Laboratory' },
  { name: 'Lab 2', label: 'Lab 2', type: 'Laboratory' },
]);

export const ROOM_TYPE_MAP = Object.freeze(
  Object.fromEntries(ROOM_CATALOG.map((r) => [r.name, r.type]))
);

export const ORIGINAL_TIMETABLE = Object.freeze([
  {
    id: 'L1',
    startMin: 600,
    endMin: 660,
    timeLabel: '10:00 AM – 11:00 AM',
    className: 'SY-A',
    subject: 'DSA',
    faculty: 'Patil',
    room: '301',
    type: 'Lecture',
    status: 'normal',
  },
  {
    id: 'L2',
    startMin: 660,
    endMin: 720,
    timeLabel: '11:00 AM – 12:00 PM',
    className: 'SY-A',
    subject: 'DBMS Lab',
    faculty: 'Kulkarni',
    room: 'Lab 2',
    type: 'Laboratory',
    status: 'normal',
  },
  {
    id: 'L3',
    startMin: 660,
    endMin: 720,
    timeLabel: '11:00 AM – 12:00 PM',
    className: 'SY-B',
    subject: 'DSA',
    faculty: 'Patil',
    room: '302',
    type: 'Lecture',
    status: 'normal',
  },
  {
    id: 'L4',
    startMin: 720,
    endMin: 780,
    timeLabel: '12:00 PM – 1:00 PM',
    className: 'SY-B',
    subject: 'Maths',
    faculty: 'Joshi',
    room: '302',
    type: 'Lecture',
    status: 'normal',
  },
]);

/**
 * Official free resource availability.
 * Only these intervals may be used to assign a replacement resource.
 * Do NOT infer that an unlisted resource is free just because it has no class in a slot.
 */
export const OFFICIAL_FREE_AVAILABILITY = Object.freeze({
  faculty: {
    Joshi: [{ startMin: 600, endMin: 720 }],     // 10:00 AM – 12:00 PM
    Deshmukh: [{ startMin: 660, endMin: 780 }],  // 11:00 AM – 1:00 PM
    Kulkarni: [{ startMin: 720, endMin: 780 }],  // 12:00 PM – 1:00 PM
  },
  room: {
    '303': [{ startMin: 600, endMin: 780 }],     // 10:00 AM – 1:00 PM
    'Lab 1': [{ startMin: 720, endMin: 780 }],   // 12:00 PM – 1:00 PM
  },
});

export function cloneTimetable(timetable) {
  return timetable.map((entry) => ({ ...entry }));
}

export function formatRoomDisplay(room) {
  if (!room) return '';
  if (room.toLowerCase().startsWith('lab')) return room;
  return `Room ${room}`;
}

export function createInitialWorkspaceState(workspaceId) {
  const original = cloneTimetable(ORIGINAL_TIMETABLE);
  return {
    workspaceId,
    originalTimetable: original,
    currentTimetable: cloneTimetable(ORIGINAL_TIMETABLE),
    activeDisruptions: [],
    approvedChanges: [],
    recoveryHistory: [],
    notices: [],
    updatedAt: new Date().toISOString(),
  };
}

export function getDatasetMetadata() {
  return {
    classes: CLASSES,
    faculty: FACULTY_LIST,
    rooms: ROOM_CATALOG,
    periods: ACADEMIC_PERIODS,
    dayStartMin: DAY_START_MIN,
    dayEndMin: DAY_END_MIN,
    officialFreeAvailability: OFFICIAL_FREE_AVAILABILITY,
    availabilityNote:
      'Faculty subject qualifications are not included in the official dataset. Replacement eligibility is strictly availability-based for this prototype.',
  };
}
