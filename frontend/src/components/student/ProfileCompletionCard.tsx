import { Link } from 'react-router-dom';
import { CheckCircle2, Circle } from 'lucide-react';

export interface CompletionChecklistItem {
  key: string;
  label: string;
  completed: boolean;
  href: string;
}

export function ProfileCompletionCard({
  percentage,
  checklist,
}: {
  percentage: number;
  checklist?: CompletionChecklistItem[];
}) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#2767B5] bg-[#2767B5]/10 px-2.5 py-0.5 rounded-full">
            Profile Completeness
          </span>
          <div className="text-2xl font-bold text-[#12203A] mt-1.5">
            {percentage}% <span className="text-sm font-normal text-slate-500">Complete</span>
          </div>
        </div>
        <div className="w-full sm:w-64">
          <div className="w-full bg-slate-200 rounded-full h-3 overflow-hidden">
            <div
              className="bg-gradient-to-r from-[#2767B5] to-[#1AA097] h-3 rounded-full transition-all duration-500"
              style={{ width: `${Math.min(100, Math.max(0, percentage))}%` }}
            />
          </div>
          <div className="flex justify-between text-[11px] text-slate-500 mt-1">
            <span>Starter</span>
            <span>Ready for Matching</span>
          </div>
        </div>
      </div>

      {checklist && checklist.length > 0 && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-3 border-t border-slate-100">
          {checklist.map((item) => (
            <Link
              key={item.key}
              to={item.href}
              className={`flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs transition-colors ${
                item.completed
                  ? 'bg-[#1AA097]/10 text-[#12203A] font-medium'
                  : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200/60'
              }`}
            >
              {item.completed ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-[#1AA097] shrink-0" />
              ) : (
                <Circle className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              )}
              <span className="truncate">{item.label}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
