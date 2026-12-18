import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Bell, Check, Inbox, Search, X } from 'lucide-react';
import { AppNotification } from '../../types';

export type BadgeVariant = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

const BADGE_CLASSES: Record<BadgeVariant, string> = {
  neutral: 'bg-slate-100 text-slate-700 border-slate-200',
  info: 'bg-blue-50 text-blue-700 border-blue-200',
  success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  warning: 'bg-amber-50 text-amber-800 border-amber-200',
  danger: 'bg-red-50 text-red-700 border-red-200',
};

export function statusToBadgeVariant(status: string): BadgeVariant {
  switch (status) {
    case 'verified':
    case 'fresh':
    case 'completed':
    case 'delivered':
    case 'accepted':
    case 'approved':
      return 'success';
    case 'urgent':
    case 'pending':
    case 'aging':
    case 'preparing':
    case 'ready_for_pickup':
    case 'quoted':
      return 'warning';
    case 'production_stopping':
    case 'rejected':
    case 'suspended':
    case 'stale':
    case 'cancelled':
    case 'disputed':
      return 'danger';
    case 'in_transit':
    case 'assigned':
    case 'open':
    case 'submitted':
      return 'info';
    default:
      return 'neutral';
  }
}

export const StatusBadge: React.FC<{ status: string; label?: string }> = ({ status, label }) => (
  <span
    className={`inline-flex items-center px-3 py-0.5 rounded-full text-xs font-semibold border ${
      BADGE_CLASSES[statusToBadgeVariant(status)]
    }`}
  >
    {label || status.replace(/_/g, ' ')}
  </span>
);

export const PageHeading: React.FC<{
  eyebrow: string;
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}> = ({ eyebrow, title, subtitle, action }) => (
  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
    <div>
      <div className="text-[11px] font-bold uppercase tracking-widest text-blue-700 mb-1">
        {eyebrow}
      </div>
      <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">{title}</h1>
      {subtitle && <p className="text-sm text-slate-500 mt-1">{subtitle}</p>}
    </div>
    {action && <div>{action}</div>}
  </div>
);

export const StatCard: React.FC<{
  label: string;
  value: string | number;
  tone?: 'blue' | 'pink' | 'green' | 'white';
  icon?: React.ReactNode;
}> = ({ label, value, tone = 'white', icon }) => {
  const toneClass = {
    white: 'bg-[var(--color-surface)]',
    blue: 'bg-[var(--color-accent)]',
    pink: 'bg-[var(--color-accent)]',
    green: 'bg-emerald-50/70',
  }[tone];

  return (
    <div
      className={`${toneClass} rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.06)] hover:shadow-[0_8px_24px_-6px_rgba(29,78,216,0.12)] transition-all duration-200 flex items-start justify-between gap-2.5 sm:gap-3`}
    >
      <div className="min-w-0">
        <div className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-slate-500 truncate">{label}</div>
        <div className="text-xl sm:text-2xl font-bold text-slate-900 mt-1 sm:mt-1.5">{value}</div>
      </div>
      {icon && (
        <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-blue-700">
          {icon}
        </div>
      )}
    </div>
  );
};

export const ContentCard: React.FC<{
  category?: string;
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
  tone?: 'white' | 'blue' | 'pink';
  children: React.ReactNode;
  className?: string;
}> = ({ category, title, subtitle, action, tone = 'white', children, className = '' }) => {
  const bg = {
    white: 'bg-[var(--color-surface)]',
    blue: 'bg-[var(--color-accent)]',
    pink: 'bg-[var(--color-accent)]',
  }[tone];

  return (
    <div
      className={`${bg} rounded-2xl border border-slate-200/90 shadow-[0_2px_12px_-3px_rgba(15,23,42,0.06)] transition-shadow duration-200 ${className}`}
    >
      {(title || category || action) && (
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-100 flex flex-wrap items-start justify-between gap-3 sm:gap-4">
          <div className="min-w-0">
            {category && (
              <div className="text-[11px] font-bold uppercase tracking-wider text-blue-700 mb-0.5">
                {category}
              </div>
            )}
            {title && <h3 className="text-base font-bold text-slate-900 break-words">{title}</h3>}
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      <div className="p-4 sm:p-6">{children}</div>
    </div>
  );
};

export const Button: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: 'primary' | 'secondary' | 'danger';
    size?: 'sm' | 'md';
    loading?: boolean;
  }
> = ({ variant = 'primary', size = 'md', loading, disabled, children, className = '', ...props }) => {
  const variants = {
    primary: 'bg-blue-700 text-white hover:bg-blue-600 border-blue-700 shadow-sm shadow-blue-700/20',
    secondary: 'bg-white text-slate-800 hover:bg-slate-50 border-slate-200 shadow-xs',
    danger: 'bg-red-600 text-white hover:bg-red-700 border-red-600 shadow-sm shadow-red-600/20',
  };
  const sizes = {
    sm: 'px-3.5 py-1.5 text-xs',
    md: 'px-4 py-2 text-sm',
  };

  return (
    <button
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 rounded-full font-semibold border transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {loading && (
        <span className="h-3.5 w-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
      )}
      {children}
    </button>
  );
};

export const PrimaryButton: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & { size?: 'sm' | 'md'; loading?: boolean }
> = (props) => <Button variant="primary" {...props} />;

export const SecondaryButton: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & { size?: 'sm' | 'md'; loading?: boolean }
> = (props) => <Button variant="secondary" {...props} />;

export const SearchBar: React.FC<{
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
}> = ({ value, onChange, placeholder = 'Search...' }) => (
  <div className="relative flex-1 min-w-0 w-full sm:min-w-52">
    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
    <input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full pl-10 pr-4 py-2 rounded-full border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
    />
  </div>
);

export const FormField: React.FC<{ label: string; children: React.ReactNode }> = ({
  label,
  children,
}) => (
  <div>
    <label className="block text-xs font-semibold text-slate-700 mb-1.5">{label}</label>
    {children}
  </div>
);

export const Dropdown: React.FC<React.SelectHTMLAttributes<HTMLSelectElement>> = ({
  className = '',
  ...props
}) => (
  <select
    className={`px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600 ${className}`}
    {...props}
  />
);

export function DataTable<T>({
  columns,
  rows,
  keyExtractor,
}: {
  columns: Array<{ header: string; render: (row: T) => React.ReactNode }>;
  rows: T[];
  keyExtractor: (row: T) => string;
}) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200">
      <table className="w-full text-left border-collapse text-sm">
        <thead className="bg-slate-50 border-b border-slate-200">
          <tr>
            {columns.map((c) => (
              <th key={c.header} className="px-4 py-3 text-xs font-bold uppercase tracking-wider text-slate-500">
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 bg-white">
          {rows.map((row) => (
            <tr key={keyExtractor(row)} className="hover:bg-blue-50/30">
              {columns.map((c) => (
                <td key={c.header} className="px-4 py-3 text-slate-800">
                  {c.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export const Modal: React.FC<{
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}> = ({ open, title, onClose, children }) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-5 sm:p-6">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
          <h3 className="font-bold text-slate-900">{title}</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
};

export const NotificationPanel: React.FC<{
  unreadCount: number;
  notifications?: AppNotification[];
  onMarkRead?: (id: string) => void;
  onMarkAllRead?: () => void;
}> = ({ unreadCount, notifications = [], onMarkRead, onMarkAllRead }) => {
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  return (
    <div ref={panelRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="relative p-2 rounded-full bg-slate-100 hover:bg-slate-200/80 text-slate-700 transition-colors cursor-pointer"
        aria-label="Notifications"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-blue-700 text-white text-[10px] font-bold flex items-center justify-center">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] bg-white rounded-2xl border border-slate-200 shadow-xl z-50 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Notifications ({unreadCount} unread)
            </span>
            {unreadCount > 0 && onMarkAllRead && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="text-[11px] font-semibold text-blue-700 hover:underline cursor-pointer flex items-center gap-1"
              >
                <Check className="w-3 h-3" /> Mark all read
              </button>
            )}
          </div>
          <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
            {notifications.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">No notifications yet.</div>
            ) : (
              notifications.slice(0, 12).map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => !n.is_read && onMarkRead?.(n.id)}
                  className={`w-full text-left px-4 py-3 transition-colors ${
                    n.is_read ? 'bg-white' : 'bg-blue-50/60 hover:bg-blue-50 cursor-pointer'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900">{n.title}</span>
                    {!n.is_read && <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0 mt-1" />}
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5 line-clamp-2">{n.message}</p>
                  <div className="text-[10px] text-slate-400 mt-1">
                    {new Date(n.created_at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export const SkeletonCards: React.FC<{ count?: number }> = ({ count = 3 }) => (
  <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
    {Array.from({ length: count }).map((_, i) => (
      <div key={i} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3 animate-pulse">
        <div className="h-3 w-24 bg-slate-200 rounded" />
        <div className="h-4 w-3/4 bg-slate-200 rounded" />
        <div className="h-3 w-1/2 bg-slate-100 rounded" />
      </div>
    ))}
  </div>
);

export const LoadingState: React.FC<{ label?: string }> = ({ label = 'Loading UdyogMitra data...' }) => (
  <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
    <span className="h-5 w-5 border-2 border-blue-700 border-t-transparent rounded-full animate-spin" />
    <span>{label}</span>
  </div>
);

export const EmptyState: React.FC<{ title: string; description: string; action?: React.ReactNode }> = ({
  title,
  description,
  action,
}) => (
  <div className="text-center py-12 px-4 rounded-2xl border border-dashed border-slate-300 bg-slate-50/70">
    <Inbox className="w-8 h-8 text-slate-400 mx-auto mb-2" />
    <h4 className="text-sm font-bold text-slate-900">{title}</h4>
    <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">{description}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const ErrorState: React.FC<{ message: string; onRetry?: () => void }> = ({ message, onRetry }) => (
  <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-sm flex items-center justify-between gap-4">
    <div className="flex items-center gap-2">
      <AlertTriangle className="w-4 h-4 shrink-0" />
      <span>{message}</span>
    </div>
    {onRetry && (
      <button onClick={onRetry} className="text-xs font-bold underline cursor-pointer">
        Retry
      </button>
    )}
  </div>
);
