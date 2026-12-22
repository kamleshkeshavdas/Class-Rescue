# ClassRescue

> *See the impact. Test the alternatives. Rescue the day.*

ClassRescue is an AI-assisted timetable recovery and decision-support application for college timetable coordinators. Describe a teacher absence, classroom block, or laboratory failure in plain English, compare independently verified recovery plans, stress-test backup resilience, and apply updates directly to today's timetable with copy-ready student notices.

## Key Capabilities

- **Natural-language disruption understanding** — Isolated backend Gemini parser (`GEMINI_API_KEY`) paired with a deterministic fallback parser and contextual clarification prompts.
- **Deterministic Minimum Disruption Recovery Engine** — Complete candidate enumeration with lexicographic ranking, lab suitability enforcement, and explicit alternative-time rescheduling when no same-time replacement exists.
- **Independent Clash Validator** — Independently checks teacher, class, and room collisions, official free-period availability, and active disruption compliance.
- **What-If Simulation & One-Click Stress Test** — Explore hypothetical disruptions without mutating the live timetable, and test whether a backup exists if your chosen substitute becomes unavailable.
- **Consecutive Disruptions & Safe Undo** — Tracks active constraints across sequential disruptions, flags invalidated earlier fixes, and prevents unsafe undo actions.
- **Copy-Ready Student Notices** — Automatically generated after approval, with full activity and notice history.
- **Graceful Persistence** — Uses MongoDB Atlas via Mongoose when `MONGODB_URI` is set, and falls back seamlessly to isolated per-browser demo persistence when unavailable.

## Quick Start

```bash
npm install
npm run dev
```

- Frontend dev server: `http://localhost:5173` (proxies `/api` to Express)
- Backend API server: `http://localhost:3000`
- Health endpoint: `GET /api/health`

## Commands

| Command | Purpose |
| --- | --- |
| `npm install` | Install all dependencies |
| `npm run dev` | Run Express API + Vite frontend together |
| `npm run build` | Build production React bundle into `dist/` |
| `npm test` | Run automated scheduling, parser, and validator tests |
| `npm start` | Start production Express server (serves `dist/` + `/api/*`) |

## Environment Variables

Copy `.env.example` to `.env` (all optional — ClassRescue runs cleanly out of the box):

- `MONGODB_URI` — MongoDB Atlas connection string (optional; falls back to demo persistence).
- `GEMINI_API_KEY` — Google Gemini API key for LLM-assisted parsing (optional; falls back to deterministic parser).
- `GEMINI_MODEL` — Gemini model name (defaults to `gemini-2.0-flash`).
- `PORT` — Server port (defaults to `3000`, set automatically by Render).

## Prototype Assumptions

- Uses the exact official 4-lecture timetable (L1–L4) and official free resource availability (Joshi, Deshmukh, Kulkarni, Room 303, Lab 1).
- Faculty subject qualifications are not included in the dataset, so replacement eligibility is strictly availability-based.
- Half-open minute intervals `[start, end)` prevent false clashes between consecutive periods. `12–1` is treated as noon to 1:00 PM.

## Deployment

See [DEPLOYMENT.md](./DEPLOYMENT.md) for single-service Render deployment steps.
