import { LayoutDashboard, PlayCircle, History, ShieldCheck, Menu, X } from 'lucide-react';
import { useState } from 'react';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'new-run', label: 'New Reconciliation', icon: PlayCircle },
  { id: 'history', label: 'History & Audits', icon: History },
  { id: 'system', label: 'System & Resilience', icon: ShieldCheck },
];

export function Sidebar({ activeView, onNavigate, healthOk }) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSelect = (id) => {
    onNavigate(id);
    setMobileOpen(false);
  };

  return (
    <>
      {/* Mobile Header */}
      <div className="lg:hidden sticky top-0 z-30 flex items-center justify-between bg-slate-900 text-white px-4 py-3 shadow">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-indigo-500 flex items-center justify-center font-bold text-sm">
            RF
          </div>
          <span className="font-semibold tracking-tight">ReconFlow</span>
        </div>
        <button
          onClick={() => setMobileOpen((v) => !v)}
          className="p-1.5 rounded-lg hover:bg-slate-800"
          aria-label="Toggle menu"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile Overlay */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-20 bg-black/50" onClick={() => setMobileOpen(false)} />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-30 h-screen w-64 bg-slate-900 text-slate-100 flex flex-col justify-between transition-transform duration-200 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div>
          <div className="p-6 border-b border-slate-800 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-500 flex items-center justify-center font-bold text-white shadow-sm">
              RF
            </div>
            <div>
              <div className="font-semibold text-white leading-tight">ReconFlow</div>
              <div className="text-xs text-slate-400">B2B Sales Audit · MERN</div>
            </div>
          </div>

          <nav className="p-4 space-y-1">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const isActive = activeView === id || (activeView === 'run-detail' && id === 'history');
              return (
                <button
                  key={id}
                  onClick={() => handleSelect(id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition ${
                    isActive
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-slate-800 space-y-2">
          <div className="flex items-center gap-2 text-xs">
            <span
              className={`w-2 h-2 rounded-full ${
                healthOk === true ? 'bg-emerald-400' : healthOk === false ? 'bg-amber-400' : 'bg-slate-500'
              }`}
            />
            <span className="text-slate-300">
              {healthOk === true
                ? 'API & MongoDB Online'
                : healthOk === false
                ? 'DB Reconnecting / Degraded'
                : 'Checking server...'}
            </span>
          </div>
          <div className="text-[11px] text-slate-500">
            Moglix / Amazon COD vs E-Payment 3-Way Reconciliation
          </div>
        </div>
      </aside>
    </>
  );
}
