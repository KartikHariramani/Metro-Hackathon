import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Menu } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { Sidebar, SidebarNavItem } from '../components/ui/Sidebar';
import { NotificationPanel, StatusBadge } from '../components/ui/DesignSystem';
import { api } from '../services/api';
import { AppNotification } from '../types';

export const DashboardLayout: React.FC<{
  navItems: SidebarNavItem[];
  activeNav: string;
  onSelectNav: (id: string) => void;
  children: React.ReactNode;
}> = ({ navItems, activeNav, onSelectNav, children }) => {
  const { user, organisation, driver, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const fetchNotifications = useCallback(() => {
    api
      .get('/notifications')
      .then((res) => {
        setNotifications(res.data.data.notifications || []);
        setUnreadCount(res.data.data.unreadCount || 0);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetchNotifications();
  }, [activeNav, fetchNotifications]);

  const handleMarkRead = async (id: string) => {
    try {
      await api.patch(`/notifications/${id}/read`);
      fetchNotifications();
    } catch {
      // ignore
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.patch('/notifications/read-all');
      fetchNotifications();
    } catch {
      // ignore
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const verificationStatus =
    user?.role === 'driver'
      ? driver?.verification_status || user.verification_status
      : organisation?.verification_status || user?.verification_status || 'pending';

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <Sidebar
        items={navItems}
        activeId={activeNav}
        onSelect={onSelectNav}
        user={user}
        onLogout={handleLogout}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-4 md:px-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            <button
              onClick={() => setMobileOpen(true)}
              className="md:hidden p-1.5 -ml-1.5 rounded-lg text-slate-700 hover:bg-slate-100 shrink-0"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-sm font-bold text-slate-900 truncate">
              {organisation?.name || (user?.role === 'driver' ? 'Driver Partner Console' : 'UdyogMitra Workspace')}
            </span>
            <span className="shrink-0">
              <StatusBadge status={verificationStatus} />
            </span>
          </div>
          <div className="shrink-0">
            <NotificationPanel
              unreadCount={unreadCount}
              notifications={notifications}
              onMarkRead={handleMarkRead}
              onMarkAllRead={handleMarkAllRead}
            />
          </div>
        </header>

        <main className="flex-1 p-4 md:p-8 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
};
