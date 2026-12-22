import React from 'react';
import { CalendarDays, AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';

export function SummaryRow({ scheduled, affected, recovered, unresolved }) {
  const items = [
    {
      label: 'Scheduled',
      value: scheduled,
      icon: CalendarDays,
      color: 'text-slate-700',
      iconBg: 'bg-slate-100 text-slate-600',
    },
    {
      label: 'Affected',
      value: affected,
      icon: AlertTriangle,
      color: affected > 0 ? 'text-amber-700' : 'text-slate-700',
      iconBg: affected > 0 ? 'bg-amber-50 text-amber-600' : 'bg-slate-100 text-slate-500',
    },
    {
      label: 'Recovered',
      value: recovered,
      icon: CheckCircle2,
      color: recovered > 0 ? 'text-emerald-700' : 'text-slate-700',
      iconBg: recovered > 0 ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-500',
    },
    {
      label: 'Unresolved',
      value: unresolved,
      icon: XCircle,
      color: unresolved > 0 ? 'text-red-700' : 'text-slate-700',
      iconBg: unresolved > 0 ? 'bg-red-50 text-red-600' : 'bg-slate-100 text-slate-500',
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <div
            key={item.label}
            className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
          >
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                {item.label}
              </p>
              <p className={`mt-0.5 text-xl font-semibold tabular-nums ${item.color}`}>
                {item.value}
              </p>
            </div>
            <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${item.iconBg}`}>
              <Icon className="h-4 w-4" />
            </div>
          </div>
        );
      })}
    </div>
  );
}
