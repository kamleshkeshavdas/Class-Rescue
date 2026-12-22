import React from 'react';
import {
  FlaskConical,
  User,
  MapPin,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  ArrowRight,
  Clock,
} from 'lucide-react';
import { ACADEMIC_PERIODS, formatRangeShort } from '../../shared/timeUtils.js';
import { CLASSES, formatRoomDisplay } from '../../shared/officialData.js';

function getVisualState(lecture, affectedIds, proposedMap) {
  if (proposedMap && proposedMap[lecture.id]) {
    const ch = proposedMap[lecture.id];
    if (ch.status === 'unresolved') return 'unresolved';
    return 'proposed';
  }
  if (lecture.status === 'unresolved') return 'unresolved';
  if (affectedIds.has(lecture.id)) return 'affected';
  if (lecture.status === 'recovered') return 'recovered';
  return 'normal';
}

const STATE_STYLES = {
  normal: {
    card: 'border-slate-300 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.05)] hover:border-[#0F2544]/50',
    badge: null,
  },
  affected: {
    card: 'border-amber-500 bg-amber-50 ring-1 ring-amber-400 shadow-sm',
    badge: { label: 'Affected', className: 'bg-amber-200 text-amber-950', icon: AlertTriangle },
  },
  proposed: {
    card: 'border-indigo-500 bg-indigo-50 ring-1 ring-indigo-300 border-dashed shadow-sm',
    badge: { label: 'Proposed change', className: 'bg-indigo-600 text-white', icon: ArrowRight },
  },
  recovered: {
    card: 'border-emerald-500 bg-emerald-50 ring-1 ring-emerald-400 shadow-sm',
    badge: { label: 'Recovered', className: 'bg-emerald-600 text-white', icon: CheckCircle2 },
  },
  unresolved: {
    card: 'border-red-500 bg-red-50 ring-1 ring-red-400 shadow-sm',
    badge: { label: 'Unresolved', className: 'bg-red-600 text-white', icon: XCircle },
  },
};

function LectureCard({ lecture, originalLecture, visualState, proposedChange }) {
  const isLab = lecture.type === 'Laboratory';
  const style = STATE_STYLES[visualState] || STATE_STYLES.normal;
  const BadgeIcon = style.badge?.icon;

  const facultyDisplay = proposedChange && proposedChange.status !== 'unresolved'
    ? proposedChange.proposed.faculty
    : lecture.faculty;
  const roomDisplay = proposedChange && proposedChange.status !== 'unresolved'
    ? proposedChange.proposed.room
    : lecture.room;

  const facultyChanged =
    (proposedChange && proposedChange.facultyChanged) ||
    (originalLecture && lecture.faculty !== originalLecture.faculty && lecture.status === 'recovered');
  const roomChanged =
    (proposedChange && proposedChange.roomChanged) ||
    (originalLecture && lecture.room !== originalLecture.room && lecture.status === 'recovered');
  const timeChanged =
    (proposedChange && proposedChange.timeChanged) ||
    (originalLecture && lecture.startMin !== originalLecture.startMin && lecture.status === 'recovered');

  return (
    <div
      className={`animate-fade-in relative flex h-full flex-col justify-between rounded-xl border p-3.5 transition-all ${style.card}`}
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[14px] font-semibold text-slate-900">{lecture.subject}</span>
            {isLab && (
              <span className="inline-flex items-center gap-1 rounded-md border border-indigo-200/80 bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-indigo-700">
                <FlaskConical className="h-2.5 w-2.5" />
                Lab
              </span>
            )}
          </div>
          {style.badge && (
            <span
              className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${style.badge.className}`}
            >
              <BadgeIcon className="h-2.5 w-2.5" />
              {style.badge.label}
            </span>
          )}
        </div>

        <div className="mt-2.5 space-y-1.5 text-[12px] text-slate-600">
          <div className="flex items-center gap-1.5">
            <User className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span className={facultyChanged ? 'font-semibold text-slate-900' : ''}>
              Prof. {facultyDisplay}
            </span>
            {proposedChange?.facultyChanged && proposedChange.status !== 'unresolved' && (
              <span className="text-[11px] text-slate-400 line-through">
                {proposedChange.previous.faculty}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span className={roomChanged ? 'font-semibold text-slate-900' : ''}>
              {formatRoomDisplay(roomDisplay)}
            </span>
            {proposedChange?.roomChanged && proposedChange.status !== 'unresolved' && (
              <span className="text-[11px] text-slate-400 line-through">
                {formatRoomDisplay(proposedChange.previous.room)}
              </span>
            )}
          </div>
          {timeChanged && (
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-indigo-700">
              <Clock className="h-3 w-3 shrink-0" />
              <span>
                {proposedChange
                  ? `Moved from ${formatRangeShort(proposedChange.previous.startMin, proposedChange.previous.endMin)}`
                  : `Moved from ${formatRangeShort(originalLecture.startMin, originalLecture.endMin)}`}
              </span>
            </div>
          )}
        </div>
      </div>

      {visualState === 'unresolved' && (
        <p className="mt-2.5 rounded-md bg-red-100/80 px-2 py-1 text-[11px] font-medium text-red-800">
          {lecture.unresolvedReason || 'No valid replacement available'}
        </p>
      )}
    </div>
  );
}

export function TimetableGrid({
  timetable = [],
  originalTimetable = [],
  affectedIds = new Set(),
  proposedPlan = null,
}) {
  const origMap = Object.fromEntries(originalTimetable.map((l) => [l.id, l]));

  // When previewing a proposed plan, show the proposed timetable layout so moved classes appear in their new slot
  const displayLectures = proposedPlan ? proposedPlan.proposedTimetable : timetable;
  const proposedMap = {};
  if (proposedPlan) {
    for (const c of proposedPlan.changes) {
      proposedMap[c.lectureId] = c;
    }
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-[0_2px_6px_rgba(15,23,42,0.06)]">
      {/* Desktop & tablet grid */}
      <div className="hidden sm:block">
        <div className="grid grid-cols-[118px_1fr_1fr] border-b border-slate-300 bg-[#0F2544] text-white">
          <div className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-200">
            Time
          </div>
          {CLASSES.map((cls) => (
            <div
              key={cls}
              className="border-l border-white/20 px-4 py-3 text-[12px] font-bold uppercase tracking-wider text-white"
            >
              {cls}
            </div>
          ))}
        </div>

        <div className="divide-y divide-slate-300">
          {ACADEMIC_PERIODS.map((period) => (
            <div key={period.id} className="grid grid-cols-[118px_1fr_1fr]">
              <div className="flex flex-col justify-center bg-slate-50 px-4 py-4">
                <span className="text-[14px] font-bold text-[#0F2544]">
                  {period.shortLabel}
                </span>
                <span className="mt-0.5 text-[11px] font-medium leading-tight text-slate-600">
                  {period.label.replace(' – ', '\n')}
                </span>
              </div>

              {CLASSES.map((cls) => {
                const slotLectures = displayLectures.filter(
                  (l) => l.className === cls && l.startMin === period.startMin
                );
                return (
                  <div
                    key={`${period.id}-${cls}`}
                    className="min-h-[122px] border-l border-slate-300 p-3"
                  >
                    {slotLectures.length > 0 ? (
                      <div className="flex h-full flex-col gap-2">
                        {slotLectures.map((lec) => (
                          <LectureCard
                            key={lec.id}
                            lecture={lec}
                            originalLecture={origMap[lec.id]}
                            visualState={getVisualState(lec, affectedIds, proposedMap)}
                            proposedChange={proposedMap[lec.id]}
                          />
                        ))}
                      </div>
                    ) : (
                      <div className="flex h-full min-h-[98px] items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/80">
                        <span className="text-[11px] font-semibold text-slate-500">Free period</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Mobile stacked grouped cards */}
      <div className="divide-y divide-slate-300 sm:hidden">
        {ACADEMIC_PERIODS.map((period) => {
          const periodLectures = displayLectures.filter((l) => l.startMin === period.startMin);
          return (
            <div key={period.id} className="p-3.5">
              <div className="mb-2.5 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900">{period.label}</span>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                  {period.shortLabel}
                </span>
              </div>
              <div className="space-y-2.5">
                {CLASSES.map((cls) => {
                  const lec = periodLectures.find((l) => l.className === cls);
                  if (!lec) {
                    return (
                      <div
                        key={cls}
                        className="flex items-center justify-between rounded-lg border border-dashed border-slate-200 px-3 py-2 text-[11px] text-slate-400"
                      >
                        <span className="font-medium text-slate-500">{cls}</span>
                        <span>Free period</span>
                      </div>
                    );
                  }
                  return (
                    <div key={cls}>
                      <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        {cls}
                      </p>
                      <LectureCard
                        lecture={lec}
                        originalLecture={origMap[lec.id]}
                        visualState={getVisualState(lec, affectedIds, proposedMap)}
                        proposedChange={proposedMap[lec.id]}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Subtle legend + dataset note */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/60 px-4 py-2.5 text-[11px] text-slate-500">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-amber-400" />
            Affected
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-indigo-500" />
            Proposed
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            Recovered
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-red-500" />
            Unresolved
          </span>
        </div>
        <span className="text-[10px] text-slate-400">
          Availability-based eligibility (official dataset)
        </span>
      </div>
    </div>
  );
}
