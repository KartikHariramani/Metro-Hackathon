import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Menu } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { Sidebar, SidebarNavItem } from '../components/ui/Sidebar';
import { NotificationPanel, StatusBadge } from '../components/ui/DesignSystem';
import { api } from '../services/api';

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

  useEffect(() => {
    api
      .get('/notifications?unreadOnly=true')
      .then((res) => setUnreadCount(res.data.data.unreadCount || 0))
      .catch(() => {});
  }, [activeNav]);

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
        <header className="h-16 bg-white border-b border-slate-200 px-4 md:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button onClick={() => setMobileOpen(true)} className="md:hidden text-slate-700">
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-sm font-bold text-slate-900 truncate">
              {organisation?.name || (user?.role === 'driver' ? 'Driver Partner Console' : 'UdyogMitra Workspace')}
            </span>
            <StatusBadge status={verificationStatus} />
          </div>
          <NotificationPanel unreadCount={unreadCount} />
        </header>

        <main className="flex-1 p-4 md:p-8 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
};
