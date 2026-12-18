import React from 'react';
import { Link } from 'react-router-dom';
import { LogOut, Wrench, X } from 'lucide-react';
import { Profile } from '../../types';

export interface SidebarNavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
}

export const Sidebar: React.FC<{
  items: SidebarNavItem[];
  activeId: string;
  onSelect: (id: string) => void;
  user: Profile | null;
  onLogout: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}> = ({ items, activeId, onSelect, user, onLogout, mobileOpen, onCloseMobile }) => {
  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/45 backdrop-blur-[1px] md:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-white border-r border-slate-200 flex flex-col justify-between transition-transform duration-200 md:static md:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          <div className="px-5 py-5 border-b border-slate-100 flex items-center justify-between">
            <Link to="/" className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-slate-900 flex items-center justify-center shadow-sm">
                <Wrench className="w-4 h-4 text-white" />
              </div>
              <div>
                <div className="text-base font-bold text-slate-900 leading-tight">UdyogMitra</div>
                <div className="text-[11px] font-medium text-blue-700">उद्योगमित्र • Industrial</div>
              </div>
            </Link>
            <button
              onClick={onCloseMobile}
              className="md:hidden p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              aria-label="Close navigation menu"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav className="p-3 space-y-1">
            {items.map((item) => {
              const active = activeId === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    onSelect(item.id);
                    onCloseMobile();
                  }}
                  className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-full text-sm font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-blue-700 text-white shadow-sm shadow-blue-700/25'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="p-4 border-t border-slate-100 bg-slate-50/70 space-y-3">
        <div className="px-2">
          <div className="text-xs font-bold text-slate-900 truncate">{user?.full_name}</div>
          <div className="text-[11px] text-slate-500 capitalize">{user?.role} Portal</div>
        </div>
        <button
          onClick={onLogout}
          className="w-full flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign Out
        </button>
      </div>
      </aside>
    </>
  );
};
