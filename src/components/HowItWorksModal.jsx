import React from 'react';
import { X, BrainCircuit, GitBranch, ShieldCheck, UserCheck, Info } from 'lucide-react';

export function HowItWorksModal({ open, onClose }) {
  if (!open) return null;

  const steps = [
    {
      icon: BrainCircuit,
      title: '1. AI understands the disruption',
      desc: 'A backend LLM parser (or the built-in deterministic fallback) extracts structured resource, time, and reason fields—and asks for clarification when ambiguous.',
    },
    {
      icon: GitBranch,
      title: '2. Scheduling rules generate alternatives',
      desc: 'A deterministic Minimum Disruption Recovery Engine enumerates clash-free candidate plans across all affected classes and ranks them lexicographically.',
    },
    {
      icon: ShieldCheck,
      title: '3. Independent checks prevent clashes',
      desc: 'Every candidate plan is independently verified for teacher, class, and room collisions, room suitability (labs only in labs), and official availability.',
    },
    {
      icon: UserCheck,
      title: '4. The coordinator approves the final plan',
      desc: 'Nothing changes without confirmation. Use What-If Simulation or one-click stress tests to verify resilience before committing and generating notices.',
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-slate-900/30 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="animate-fade-in relative w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">How ClassRescue works</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              AI-assisted understanding paired with deterministic constraint solving.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-3">
          {steps.map((s) => {
            const Icon = s.icon;
            return (
              <div
                key={s.title}
                className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                  <Icon className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-900">{s.title}</p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600">{s.desc}</p>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-4 flex items-start gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-[11px] text-slate-600">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
          <p>
            <strong>Dataset note:</strong> Replacement eligibility is strictly availability-based
            using the official dataset (Joshi, Deshmukh, Kulkarni, Room 303, Lab 1). Faculty subject
            qualifications are not provided, so ClassRescue never invents subject expertise or
            unlisted free slots.
          </p>
        </div>
      </div>
    </div>
  );
}
