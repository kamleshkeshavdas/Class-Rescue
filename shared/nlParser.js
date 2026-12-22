/**
 * Deterministic natural-language disruption parser for ClassRescue.
 * Supports synonyms, faculty titles, room/lab variations, academic time ranges,
 * compound disruptions, unknown entity rejection, and contextual clarification.
 */

import { FACULTY_LIST, ROOM_CATALOG } from './officialData.js';
import {
  DAY_START_MIN,
  DAY_END_MIN,
  ACADEMIC_PERIODS,
  normalizeAcademicHour,
  formatRange,
} from './timeUtils.js';

const REASON_PATTERNS = [
  { regex: /\b(pcs?|computers?|systems?|machines?)\s+(are\s+)?(down|broken|not\s+working|out\s+of\s+order|offline)\b/i, label: 'Lab PCs down' },
  { regex: /\b(power\s*(cut|outage)|no\s+power|electricity)\b/i, label: 'Power outage' },
  { regex: /\b(projector|ac|air\s*conditioner|equipment)\s+(is\s+)?(down|broken|not\s+working)\b/i, label: 'Equipment issue' },
  { regex: /\b(maintenance|repair|renovation)\b/i, label: 'Under maintenance' },
  { regex: /\b(on\s+leave|leave)\b/i, label: 'On leave' },
  { regex: /\b(sick|unwell|ill|medical|emergency)\b/i, label: 'Medical / personal leave' },
  { regex: /\b(absent)\b/i, label: 'Absent' },
  { regex: /\b(blocked|occupied|reserved|booked|exam)\b/i, label: 'Blocked / reserved' },
  { regex: /\b(closed|locked|unavailable|not\s+available|won'?t\s+be\s+there|not\s+coming|out\s+today|not\s+free|busy)\b/i, label: 'Unavailable' },
];

const UNCLEAR_TIME_WORDS = /\b(later|soon|sometime|some\s*time|a\s+bit|for\s+a\s+while|shortly|in\s+a\s+few)\b/i;
const ALL_DAY_WORDS = /\b(today|all\s+day|full\s+day|whole\s+day|entire\s+day|for\s+the\s+day)\b/i;

function extractReason(text) {
  for (const p of REASON_PATTERNS) {
    if (p.regex.test(text)) return p.label;
  }
  return 'Unavailable';
}

function parseTimeExpression(text) {
  const cleaned = text.replace(/[–—]/g, '-');

  // 1. "between X and Y" / "from X to Y" / "X to Y" / "X - Y"
  const rangeRegex =
    /\b(?:between|from)?\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(?:and|to|-)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i;
  const rangeMatch = cleaned.match(rangeRegex);
  if (rangeMatch) {
    const [, h1, m1, mer1, h2, m2, mer2] = rangeMatch;
    const s = normalizeAcademicHour(h1, m1 || 0, mer1 || null);
    const e = normalizeAcademicHour(h2, m2 || 0, mer2 || null);
    if (s !== null && e !== null) {
      if (e <= s) {
        return { error: `Invalid time interval (${h1}${m1 ? ':' + m1 : ''} to ${h2}${m2 ? ':' + m2 : ''}). End time must be after start time.` };
      }
      // Clamp to academic day check
      const startMin = Math.max(DAY_START_MIN, s);
      const endMin = Math.min(DAY_END_MIN, e);
      if (endMin <= startMin) {
        return { error: `Time range ${formatRange(s, e)} is outside today's academic schedule (10:00 AM – 1:00 PM).` };
      }
      return { startMin, endMin, scope: 'range', explicit: true };
    }
  }

  // 2. "after X" / "post X" / "from X onwards" / "X onwards" / "from X" (when no "to Y" follows)
  const afterRegex =
    /\b(?:after|post|from|starting\s+(?:at|from)?)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?(?:\s*onwards?)?\b/i;
  const afterMatch = cleaned.match(afterRegex);
  if (afterMatch) {
    const [, h, m, mer] = afterMatch;
    const s = normalizeAcademicHour(h, m || 0, mer || null);
    if (s !== null) {
      const startMin = Math.max(DAY_START_MIN, s);
      if (startMin >= DAY_END_MIN) {
        return { error: `Time after ${h}${m ? ':' + m : ''} is outside today's academic schedule (10:00 AM – 1:00 PM).` };
      }
      return { startMin, endMin: DAY_END_MIN, scope: 'from_time', explicit: true };
    }
  }

  // 3. "X onwards"
  const onwardsRegex = /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s+onwards?\b/i;
  const onwardsMatch = cleaned.match(onwardsRegex);
  if (onwardsMatch) {
    const [, h, m, mer] = onwardsMatch;
    const s = normalizeAcademicHour(h, m || 0, mer || null);
    if (s !== null) {
      const startMin = Math.max(DAY_START_MIN, s);
      if (startMin >= DAY_END_MIN) {
        return { error: `Time from ${h} onwards is outside today's academic schedule (10:00 AM – 1:00 PM).` };
      }
      return { startMin, endMin: DAY_END_MIN, scope: 'from_time', explicit: true };
    }
  }

  // 4. "until X" / "till X" / "before X"
  const untilRegex = /\b(?:until|till|before|up\s*to)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i;
  const untilMatch = cleaned.match(untilRegex);
  if (untilMatch) {
    const [, h, m, mer] = untilMatch;
    const e = normalizeAcademicHour(h, m || 0, mer || null);
    if (e !== null) {
      const endMin = Math.min(DAY_END_MIN, e);
      if (endMin <= DAY_START_MIN) {
        return { error: `Time before ${h} is outside today's academic schedule (10:00 AM – 1:00 PM).` };
      }
      return { startMin: DAY_START_MIN, endMin, scope: 'until_time', explicit: true };
    }
  }

  // 5. Vague time word ("later", "soon", etc.) -> request clarification
  if (UNCLEAR_TIME_WORDS.test(cleaned) && !ALL_DAY_WORDS.test(cleaned)) {
    return { ambiguousTime: true };
  }

  // 6. Explicit all day / today
  if (ALL_DAY_WORDS.test(cleaned)) {
    return { startMin: DAY_START_MIN, endMin: DAY_END_MIN, scope: 'all_day', explicit: true };
  }

  // 7. No time specified -> default to all day for clear single-resource statements like "Lab 2 PCs are down"
  return { startMin: DAY_START_MIN, endMin: DAY_END_MIN, scope: 'all_day', explicit: false };
}

function findFacultyMatches(text) {
  const matches = [];
  for (const name of FACULTY_LIST) {
    const re = new RegExp(`\\b${name}\\b`, 'i');
    if (re.test(text)) {
      matches.push(name);
    }
  }
  return matches;
}

function findRoomMatches(text) {
  const matches = [];
  // Match Lab 1 / Lab 2 (including "lab1", "laboratory 2", "computer lab 2")
  for (const r of ROOM_CATALOG) {
    if (r.type === 'Laboratory') {
      const num = r.name.replace(/\D/g, '');
      const re = new RegExp(`\\b(?:computer\\s+)?(?:lab|laboratory)\\s*${num}\\b`, 'i');
      if (re.test(text)) matches.push(r.name);
    } else {
      const re = new RegExp(`\\b(?:(?:class)?room\\s*|r\\s*)?${r.name}\\b`, 'i');
      if (re.test(text)) matches.push(r.name);
    }
  }
  return matches;
}

function detectUnknownEntity(text) {
  // Check for "Room 304", "Lab 3", etc.
  const unknownRoomMatch = text.match(/\b(?:(?:class)?room|lab|laboratory)\s*(\d{1,3})\b/i);
  if (unknownRoomMatch) {
    const num = unknownRoomMatch[1];
    const isLab = /lab/i.test(unknownRoomMatch[0]);
    const normalized = isLab ? `Lab ${num}` : num;
    if (!ROOM_CATALOG.some((r) => r.name.toLowerCase() === normalized.toLowerCase())) {
      return { resourceType: 'room', name: isLab ? `Lab ${num}` : `Room ${num}` };
    }
  }

  // Check for "<Name> sir/ma'am/mam" or "Prof. <Name>" / "Dr. <Name>"
  const titleAfter = text.match(/\b([A-Z][a-z]+)\s+(?:sir|ma'?am|mam|professor|prof)\b/i);
  if (titleAfter) {
    const candidate = titleAfter[1];
    const skipWords = ['the', 'a', 'one', 'my', 'our', 'class', 'lab', 'room', 'this', 'that'];
    if (!skipWords.includes(candidate.toLowerCase()) && !FACULTY_LIST.some((f) => f.toLowerCase() === candidate.toLowerCase())) {
      return { resourceType: 'faculty', name: candidate.charAt(0).toUpperCase() + candidate.slice(1) };
    }
  }

  const titleBefore = text.match(/\b(?:prof\.?|professor|dr\.?|mr\.?|mrs\.?|ms\.?)\s+([A-Z][a-z]+)\b/i);
  if (titleBefore) {
    const candidate = titleBefore[1];
    if (!FACULTY_LIST.some((f) => f.toLowerCase() === candidate.toLowerCase())) {
      return { resourceType: 'faculty', name: candidate.charAt(0).toUpperCase() + candidate.slice(1) };
    }
  }

  return null;
}

function buildTimeClarificationOptions(baseText, resourceLabel) {
  return [
    ...ACADEMIC_PERIODS.map((p) => ({
      label: p.label,
      prompt: `${resourceLabel} is unavailable from ${p.shortLabel.replace('–', ' to ')}`,
    })),
    {
      label: 'After 11:00 AM',
      prompt: `${resourceLabel} is unavailable after 11`,
    },
    {
      label: 'All day (10:00 AM – 1:00 PM)',
      prompt: `${resourceLabel} is unavailable today`,
    },
  ];
}

function buildSingleResourceResult(text, resourceType, resourceName, timeInfo, reason) {
  return {
    resourceType,
    resourceName,
    startMin: timeInfo.startMin,
    endMin: timeInfo.endMin,
    scope: timeInfo.scope,
    disruptionReason: reason,
    rawInput: text,
  };
}

/**
 * Parses a natural-language disruption message into structured disruption(s) or a clarification request.
 */
export function parseDisruptionDeterministic(rawInput) {
  const text = (rawInput || '').trim();
  if (!text) {
    return {
      ok: false,
      parserSource: 'deterministic',
      requiresClarification: true,
      clarificationQuestion: 'Please describe the disruption (for example, "Patil sir is on leave after 11" or "Lab 2 PCs are down today").',
      clarificationOptions: [],
      disruptions: [],
    };
  }

  // Handle compound sentences split by " and " or ";" when each clause refers to distinct resources
  const clauses = text
    .split(/\s*(?:;|\band\s+(?=(?:room|lab|patil|kulkarni|joshi|deshmukh|prof|dr)))\s*/i)
    .map((c) => c.trim())
    .filter(Boolean);

  if (clauses.length > 1) {
    const collected = [];
    let anyNeedsClarification = null;
    for (const clause of clauses) {
      const sub = parseSingleClause(clause);
      if (!sub.ok) {
        anyNeedsClarification = sub;
        break;
      }
      collected.push(...sub.disruptions);
    }
    if (!anyNeedsClarification && collected.length > 0) {
      return {
        ok: true,
        parserSource: 'deterministic',
        requiresClarification: false,
        clarificationQuestion: null,
        clarificationOptions: [],
        disruptions: collected,
      };
    }
  }

  return parseSingleClause(text);
}

function parseSingleClause(text) {
  const facultyMatches = findFacultyMatches(text);
  const roomMatches = findRoomMatches(text);
  const timeInfo = parseTimeExpression(text);
  const reason = extractReason(text);

  if (timeInfo.error) {
    return {
      ok: false,
      parserSource: 'deterministic',
      requiresClarification: true,
      clarificationQuestion: timeInfo.error,
      clarificationOptions: ACADEMIC_PERIODS.map((p) => ({
        label: p.label,
        prompt: `${text.replace(/\b\d{1,2}.*$/, '').trim()} from ${p.shortLabel.replace('–', ' to ')}`.trim(),
      })),
      disruptions: [],
    };
  }

  // Ambiguous time ("Patil is unavailable later")
  if (timeInfo.ambiguousTime && (facultyMatches.length > 0 || roomMatches.length > 0)) {
    const resourceName = facultyMatches[0] || roomMatches[0];
    const displayName = facultyMatches.length > 0 ? resourceName : resourceName.startsWith('Lab') ? resourceName : `Room ${resourceName}`;
    return {
      ok: false,
      parserSource: 'deterministic',
      requiresClarification: true,
      clarificationQuestion: `Which time period is ${displayName} unavailable?`,
      clarificationOptions: buildTimeClarificationOptions(text, displayName),
      disruptions: [],
    };
  }

  // Reject unknown teacher/room explicitly rather than guessing
  if (facultyMatches.length === 0 && roomMatches.length === 0) {
    const unknown = detectUnknownEntity(text);
    if (unknown) {
      return {
        ok: false,
        parserSource: 'deterministic',
        requiresClarification: true,
        clarificationQuestion:
          unknown.resourceType === 'faculty'
            ? `"${unknown.name}" is not in today's official faculty list (${FACULTY_LIST.join(', ')}). Who is unavailable?`
            : `"${unknown.name}" is not in today's official room list (Rooms 301, 302, 303, Lab 1, Lab 2). Which room is affected?`,
        clarificationOptions:
          unknown.resourceType === 'faculty'
            ? FACULTY_LIST.map((f) => ({ label: f, prompt: `${f} is unavailable today` }))
            : ROOM_CATALOG.map((r) => ({ label: r.label, prompt: `${r.label} is unavailable today` })),
        disruptions: [],
      };
    }

    // Ambiguous generic faculty mention ("Sir is absent", "Teacher is on leave")
    if (/\b(sir|ma'?am|mam|teacher|faculty|professor|prof|he|she|someone)\b/i.test(text)) {
      const timeSuffix = timeInfo.explicit && timeInfo.scope !== 'all_day' ? ` (${formatRange(timeInfo.startMin, timeInfo.endMin)})` : '';
      return {
        ok: false,
        parserSource: 'deterministic',
        requiresClarification: true,
        clarificationQuestion: `Which faculty member is unavailable${timeSuffix}?`,
        clarificationOptions: FACULTY_LIST.map((f) => ({
          label: f,
          prompt:
            timeInfo.scope === 'from_time'
              ? `${f} is unavailable after ${Math.floor(timeInfo.startMin / 60)}`
              : timeInfo.scope === 'range'
              ? `${f} is unavailable from ${formatRange(timeInfo.startMin, timeInfo.endMin)}`
              : `${f} is absent today`,
        })),
        disruptions: [],
      };
    }

    // Ambiguous generic lab mention ("The lab is closed")
    if (/\b(lab|laboratory)\b/i.test(text)) {
      return {
        ok: false,
        parserSource: 'deterministic',
        requiresClarification: true,
        clarificationQuestion: 'Which laboratory is affected?',
        clarificationOptions: [
          { label: 'Lab 1', prompt: 'Lab 1 is unavailable today' },
          { label: 'Lab 2', prompt: 'Lab 2 is unavailable today' },
        ],
        disruptions: [],
      };
    }

    // Ambiguous generic classroom mention ("One classroom is not available")
    if (/\b(class\s*room|classroom|room|hall)\b/i.test(text)) {
      return {
        ok: false,
        parserSource: 'deterministic',
        requiresClarification: true,
        clarificationQuestion: 'Which classroom is unavailable?',
        clarificationOptions: [
          { label: 'Room 301', prompt: 'Room 301 is unavailable today' },
          { label: 'Room 302', prompt: 'Room 302 is unavailable today' },
          { label: 'Room 303', prompt: 'Room 303 is unavailable today' },
        ],
        disruptions: [],
      };
    }

    return {
      ok: false,
      parserSource: 'deterministic',
      requiresClarification: true,
      clarificationQuestion:
        'I could not identify which faculty member or room is affected. Try mentioning a name (e.g., Patil, Kulkarni, Joshi, Deshmukh) or room (e.g., Room 302, Lab 2).',
      clarificationOptions: [],
      disruptions: [],
    };
  }

  // Found explicit resource(s)
  const disruptions = [];
  for (const fac of facultyMatches) {
    disruptions.push(buildSingleResourceResult(text, 'faculty', fac, timeInfo, reason));
  }
  for (const room of roomMatches) {
    disruptions.push(buildSingleResourceResult(text, 'room', room, timeInfo, reason));
  }

  return {
    ok: true,
    parserSource: 'deterministic',
    requiresClarification: false,
    clarificationQuestion: null,
    clarificationOptions: [],
    disruptions,
  };
}
