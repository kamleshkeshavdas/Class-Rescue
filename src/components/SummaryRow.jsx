import React from 'react';
import { CalendarDays, AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';

export function SummaryRow({ scheduled, affected, recovered, unresolved }) {
  const items = [
    {
      label: 'Scheduled',
      value: scheduled,
      icon: CalendarDays,
      accent: 'border-l-[#0F2544]',
      color: 'text-[#0F2544]',
      iconBg: 'bg-slate-100 text-[#0F2544] ring-1 ring-slate-300/70',
    },
    {
      label: 'Affected',
      value: affected,
      icon: AlertTriangle,
      accent: affected > 0 ? 'border-l-amber-500' : 'border-l-slate-300',
      color: affected > 0 ? 'text-amber-700' : 'text-slate-900',
      iconBg: affected > 0 ? 'bg-amber-100 text-amber-700 ring-1 ring-amber-300' : 'bg-slate-100 text-slate-600 ring-1 ring-slate-300/70',
    },
    {
      label: 'Recovered',
      value: recovered,
      icon: CheckCircle2,
      accent: recovered > 0 ? 'border-l-emerald-600' : 'border-l-slate-300',
      color: recovered > 0 ? 'text-emerald-700' : 'text-slate-900',
      iconBg: recovered > 0 ? 'bg-emerald-100 text-emerald-700 ring-1 ring-emerald-300' : 'bg-slate-100 text-slate-600 ring-1 ring-slate-300/70',
    },
    {
      label: 'Unresolved',
      value: unresolved,
      icon: XCircle,
      accent: unresolved > 0 ? 'border-l-red-600' : 'border-l-slate-300',
      color: unresolved > 0 ? 'text-red-700' : 'text-slate-900',
      iconBg: unresolved > 0 ? 'bg-red-100 text-red-700 ring-1 ring-red-300' : 'bg-slate-100 text-slate-600 ring-1 ring-slate-300/70',
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <div
            key={item.label}
            className={`flex items-center justify-between rounded-xl border border-slate-300 border-l-4 bg-white px-4 py-3.5 shadow-[0_1px_3px_rgba(15,23,42,0.06)] ${item.accent}`}
          >
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                {item.label}
              </p>
              <p className={`mt-1 text-2xl font-bold leading-none tabular-nums ${item.color}`}>
                {item.value}
              </p>
            </div>
            <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${item.iconBg}`}>
              <Icon className="h-4.5 w-4.5" />
            </div>
          </div>
        );
      })}
    </div>
  );
}
