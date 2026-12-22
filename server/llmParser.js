/**
 * Isolated backend-only LLM parser (Gemini REST API) with strict validation
 * and graceful fallback to the deterministic natural-language parser.
 */

import { FACULTY_LIST, ROOM_CATALOG } from '../shared/officialData.js';
import { DAY_START_MIN, DAY_END_MIN, normalizeAcademicHour } from '../shared/timeUtils.js';
import { parseDisruptionDeterministic } from '../shared/nlParser.js';

const DEFAULT_MODEL = 'gemini-2.0-flash';
const REQUEST_TIMEOUT_MS = 4500;

export function getParserStatus() {
  const hasKey = Boolean((process.env.GEMINI_API_KEY || '').trim());
  const model = (process.env.GEMINI_MODEL || DEFAULT_MODEL).trim();
  return {
    llmConfigured: hasKey,
    provider: hasKey ? 'gemini' : 'deterministic-fallback',
    model: hasKey ? model : null,
  };
}

function buildSystemPrompt() {
  return `You are a structured disruption extractor for a college timetable recovery app.
Extract ONLY JSON describing the disruption(s). Never invent teachers, rooms, replacements, or schedules.

Official Faculty List: ${FACULTY_LIST.join(', ')}
Official Rooms: ${ROOM_CATALOG.map((r) => `${r.name} (${r.type})`).join(', ')}
Today's Academic Hours: 10:00 AM to 1:00 PM (12-1 means 12:00 PM to 1:00 PM).

Return STRICT JSON matching this shape:
{
  "requiresClarification": boolean,
  "clarificationQuestion": string | null,
  "disruptions": [
    {
      "resourceType": "faculty" | "room",
      "resourceName": string,
      "startTime": "HH:MM AM/PM",
      "endTime": "HH:MM AM/PM",
      "scope": "all_day" | "from_time" | "until_time" | "range",
      "disruptionReason": string
    }
  ]
}

Rules:
- If the message is ambiguous (e.g., "Sir is absent", "The lab is closed", "Patil is unavailable later", "One classroom is not available"), set requiresClarification=true and ask a concise clarificationQuestion.
- If a name is NOT in the official list, set requiresClarification=true and do NOT map it to another teacher or room.
- For "after 11" / "post 11" / "from 11 onwards", startTime="11:00 AM", endTime="1:00 PM", scope="from_time".
- For "today" / "all day", startTime="10:00 AM", endTime="1:00 PM", scope="all_day".
- Output raw JSON only, no markdown fences.`;
}

function parseClockString(str) {
  if (!str || typeof str !== 'string') return null;
  const m = str.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?$/i);
  if (!m) return null;
  return normalizeAcademicHour(m[1], m[2] || 0, m[3] || null);
}

function validateLlmResponse(parsed, rawInput) {
  if (!parsed || typeof parsed !== 'object') return null;

  if (parsed.requiresClarification) {
    return {
      ok: false,
      parserSource: 'gemini',
      requiresClarification: true,
      clarificationQuestion:
        typeof parsed.clarificationQuestion === 'string' && parsed.clarificationQuestion.trim()
          ? parsed.clarificationQuestion.trim()
          : 'Could you clarify which teacher or room is unavailable and for which time period?',
      clarificationOptions: [],
      disruptions: [],
    };
  }

  if (!Array.isArray(parsed.disruptions) || parsed.disruptions.length === 0) {
    return null;
  }

  const validRooms = new Map(ROOM_CATALOG.map((r) => [r.name.toLowerCase(), r.name]));
  const validFaculty = new Map(FACULTY_LIST.map((f) => [f.toLowerCase(), f]));

  const normalized = [];
  for (const d of parsed.disruptions) {
    if (!d || typeof d !== 'object') return null;
    const type = d.resourceType === 'room' ? 'room' : d.resourceType === 'faculty' ? 'faculty' : null;
    if (!type || typeof d.resourceName !== 'string') return null;

    let cleanName = d.resourceName.trim();
    if (type === 'room') {
      cleanName = cleanName.replace(/^room\s+/i, '').trim();
      const matched = validRooms.get(cleanName.toLowerCase());
      if (!matched) return null;
      cleanName = matched;
    } else {
      const matched = validFaculty.get(cleanName.toLowerCase());
      if (!matched) return null;
      cleanName = matched;
    }

    const startMin = parseClockString(d.startTime);
    const endMin = parseClockString(d.endTime);
    if (startMin === null || endMin === null || endMin <= startMin) return null;

    const clampedStart = Math.max(DAY_START_MIN, startMin);
    const clampedEnd = Math.min(DAY_END_MIN, endMin);
    if (clampedEnd <= clampedStart) return null;

    normalized.push({
      resourceType: type,
      resourceName: cleanName,
      startMin: clampedStart,
      endMin: clampedEnd,
      scope: ['all_day', 'from_time', 'until_time', 'range'].includes(d.scope) ? d.scope : 'range',
      disruptionReason: typeof d.disruptionReason === 'string' && d.disruptionReason.trim()
        ? d.disruptionReason.trim().slice(0, 80)
        : 'Unavailable',
      rawInput,
    });
  }

  if (normalized.length === 0) return null;

  return {
    ok: true,
    parserSource: 'gemini',
    requiresClarification: false,
    clarificationQuestion: null,
    clarificationOptions: [],
    disruptions: normalized,
  };
}

/**
 * Parses a disruption message using Gemini if GEMINI_API_KEY is configured and healthy;
 * otherwise falls back honestly to the deterministic parser.
 */
export async function parseDisruptionInput(rawInput) {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  const model = (process.env.GEMINI_MODEL || DEFAULT_MODEL).trim();

  if (!apiKey) {
    return {
      ...parseDisruptionDeterministic(rawInput),
      fallbackUsed: true,
      fallbackReason: 'No LLM API key configured — using built-in parser.',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [{ text: `${buildSystemPrompt()}\n\nUser input: "${String(rawInput).slice(0, 400)}"` }],
          },
        ],
        generationConfig: {
          temperature: 0,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    const parsedJson = JSON.parse(cleaned);
    const validated = validateLlmResponse(parsedJson, rawInput);

    if (!validated) {
      throw new Error('LLM output failed schema or dataset validation');
    }

    // If LLM requests clarification, enrich with selectable options from deterministic parser when helpful
    if (validated.requiresClarification && (!validated.clarificationOptions || validated.clarificationOptions.length === 0)) {
      const det = parseDisruptionDeterministic(rawInput);
      if (det.clarificationOptions?.length) {
        validated.clarificationOptions = det.clarificationOptions;
      }
    }

    return {
      ...validated,
      fallbackUsed: false,
      fallbackReason: null,
    };
  } catch (err) {
    console.warn(`[ClassRescue] LLM parser fallback (${err.message}).`);
    return {
      ...parseDisruptionDeterministic(rawInput),
      fallbackUsed: true,
      fallbackReason: 'AI parser unavailable — using built-in parser.',
    };
  } finally {
    clearTimeout(timer);
  }
}
