import React, { useEffect, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { BarChart3, CheckSquare, LayoutDashboard, PackageCheck, ShieldAlert } from 'lucide-react';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import {
  Button,
  ContentCard,
  Dropdown,
  EmptyState,
  ErrorState,
  FormField,
  LoadingState,
  Modal,
  PageHeading,
  StatCard,
  StatusBadge,
} from '../../components/ui/DesignSystem';
import { api } from '../../services/api';

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview & Analytics', icon: <LayoutDashboard className="w-4 h-4" /> },
  { id: 'verification', label: 'Verification Queue', icon: <CheckSquare className="w-4 h-4" /> },
  { id: 'moderation', label: 'Listing Moderation', icon: <PackageCheck className="w-4 h-4" /> },
  { id: 'disputes', label: 'Disputes', icon: <ShieldAlert className="w-4 h-4" /> },
  { id: 'audit', label: 'Audit Logs', icon: <BarChart3 className="w-4 h-4" /> },
];

export const AdminDashboard: React.FC = () => {
  const [activeNav, setActiveNav] = useState('overview');
  const [kpis, setKpis] = useState<Record<string, number>>({});
  const [pendingOrgs, setPendingOrgs] = useState<Array<{ id: string; name: string; type: string; city: string }>>([]);
  const [pendingDrivers, setPendingDrivers] = useState<Array<{ id: string; vehicle_type: string; vehicle_registration_no: string; profiles?: { full_name: string } }>>([]);
  const [listings, setListings] = useState<Array<{ id: string; title: string; part_number: string; moderation_status: string; organisations?: { name: string } }>>([]);
  const [disputes, setDisputes] = useState<Array<{ id: string; dispute_number: string; category: string; status: string; description: string; resolution_notes?: string }>>([]);
  const [logs, setLogs] = useState<Array<{ id: string; action: string; target_table: string; created_at: string }>>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Resolve Dispute Modal
  const [resolveDispute, setResolveDispute] = useState<{ id: string; dispute_number: string } | null>(null);
  const [resolveStatus, setResolveStatus] = useState<'resolved' | 'closed'>('resolved');
  const [resolutionNotes, setResolutionNotes] = useState('');

  const fetchAll = async () => {
    setLoading(true);
    setError('');
    try {
      const [kpiRes, pendRes, listRes, dispRes, logRes] = await Promise.all([
        api.get('/admin/analytics/overview'),
        api.get('/admin/verifications/pending'),
        api.get('/admin/listings'),
        api.get('/admin/disputes'),
        api.get('/admin/audit-logs'),
      ]);
      setKpis(kpiRes.data.data.kpis || {});
      setPendingOrgs(pendRes.data.data.organisations || []);
      setPendingDrivers(pendRes.data.data.drivers || []);
      setListings(listRes.data.data.listings || []);
      setDisputes(dispRes.data.data.disputes || []);
      setLogs(logRes.data.data.logs || []);
    } catch {
      setError('Failed to load admin console');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const verifyEntity = async (kind: 'organisations' | 'drivers', id: string, decision: 'verified' | 'rejected') => {
    try {
      await api.patch(`/admin/${kind}/${id}/verify`, { decision, reason: `Admin ${decision}` });
      setNotice(`Entity marked as ${decision}.`);
      fetchAll();
    } catch {
      setError('Verification failed');
    }
  };

  const moderateListing = async (id: string, moderationStatus: 'approved' | 'flagged' | 'removed') => {
    try {
      await api.patch(`/admin/listings/${id}/moderate`, { moderationStatus, reason: `Admin ${moderationStatus}` });
      setNotice(`Listing status set to ${moderationStatus}.`);
      fetchAll();
    } catch {
      setError('Listing moderation failed');
    }
  };

  const handleResolveDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolveDispute) return;
    try {
      await api.patch(`/admin/disputes/${resolveDispute.id}/resolve`, {
        status: resolveStatus,
        resolutionNotes,
      });
      setNotice(`Dispute ${resolveDispute.dispute_number} marked ${resolveStatus}.`);
      setResolveDispute(null);
      setResolutionNotes('');
      fetchAll();
    } catch {
      setError('Could not resolve dispute');
    }
  };

  const chartData = [
    { name: 'Factories', count: kpis.factoriesCount || 0 },
    { name: 'Suppliers', count: kpis.suppliersCount || 0 },
    { name: 'Drivers', count: kpis.driversCount || 0 },
    { name: 'Listings', count: kpis.listingsCount || 0 },
    { name: 'Completed', count: kpis.completedOrdersCount || 0 },
  ];

  return (
    <DashboardLayout navItems={NAV_ITEMS} activeNav={activeNav} onSelectNav={setActiveNav}>
      <PageHeading
        eyebrow="PLATFORM GOVERNANCE"
        title="UdyogMitra Admin Console"
        subtitle="Verify organisations and drivers, moderate listings, resolve disputes, and audit platform operations."
      />

      {error && <div className="mb-4"><ErrorState message={error} onRetry={fetchAll} /></div>}
      {notice && <div className="mb-4 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium">{notice}</div>}
      {loading && <LoadingState />}

      {activeNav === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
            <StatCard label="Factories" value={kpis.factoriesCount ?? 0} tone="blue" />
            <StatCard label="Suppliers" value={kpis.suppliersCount ?? 0} tone="pink" />
            <StatCard label="Drivers" value={kpis.driversCount ?? 0} tone="white" />
            <StatCard label="Completed Orders" value={kpis.completedOrdersCount ?? 0} tone="green" />
          </div>
          <ContentCard category="ANALYTICS" title="Platform Supply & Order Distribution">
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#1D4ED8" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </ContentCard>
        </div>
      )}

      {activeNav === 'verification' && (
        <ContentCard category="TRUST & SAFETY" title="Pending Organisations & Drivers">
          {pendingOrgs.length === 0 && pendingDrivers.length === 0 ? (
            <EmptyState title="Queue is clear" description="All submitted factories, suppliers, and drivers have been reviewed." />
          ) : (
            <div className="space-y-3">
              {pendingOrgs.map((org) => (
                <div key={org.id} className="p-4 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-sm">{org.name}</div>
                    <div className="text-xs text-slate-500 capitalize">{org.type} • {org.city}</div>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => verifyEntity('organisations', org.id, 'verified')}>Approve</Button>
                    <Button size="sm" variant="danger" onClick={() => verifyEntity('organisations', org.id, 'rejected')}>Reject</Button>
                  </div>
                </div>
              ))}
              {pendingDrivers.map((drv) => (
                <div key={drv.id} className="p-4 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-sm">{drv.profiles?.full_name || 'Driver'}</div>
                    <div className="text-xs text-slate-500">{drv.vehicle_type} • {drv.vehicle_registration_no}</div>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => verifyEntity('drivers', drv.id, 'verified')}>Approve</Button>
                    <Button size="sm" variant="danger" onClick={() => verifyEntity('drivers', drv.id, 'rejected')}>Reject</Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </ContentCard>
      )}

      {activeNav === 'moderation' && (
        <ContentCard category="CATALOG GOVERNANCE" title="Supplier Inventory Moderation">
          {listings.length === 0 ? (
            <EmptyState title="No listings" description="Published supplier listings will appear here." />
          ) : (
            <div className="space-y-3">
              {listings.map((item) => (
                <div key={item.id} className="p-4 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-sm text-slate-900">{item.title}</div>
                    <div className="text-xs text-slate-500 font-mono">
                      {item.part_number} • {item.organisations?.name || 'Supplier'}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={item.moderation_status} />
                    {item.moderation_status !== 'approved' && (
                      <Button size="sm" variant="secondary" onClick={() => moderateListing(item.id, 'approved')}>Approve</Button>
                    )}
                    {item.moderation_status !== 'flagged' && (
                      <Button size="sm" variant="secondary" onClick={() => moderateListing(item.id, 'flagged')}>Flag</Button>
                    )}
                    {item.moderation_status !== 'removed' && (
                      <Button size="sm" variant="danger" onClick={() => moderateListing(item.id, 'removed')}>Remove</Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </ContentCard>
      )}

      {activeNav === 'disputes' && (
        <ContentCard category="SUPPORT" title="Order Disputes">
          {disputes.length === 0 ? (
            <EmptyState title="No disputes" description="All platform orders are running smoothly." />
          ) : (
            <div className="space-y-3">
              {disputes.map((d) => (
                <div key={d.id} className="p-4 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-mono text-xs text-slate-500">{d.dispute_number} • {d.category}</div>
                    <div className="text-sm font-medium mt-0.5">{d.description}</div>
                    {d.resolution_notes && (
                      <div className="text-xs text-emerald-700 mt-1">Resolution: {d.resolution_notes}</div>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={d.status} />
                    {['open', 'under_review'].includes(d.status) && (
                      <Button size="sm" onClick={() => setResolveDispute({ id: d.id, dispute_number: d.dispute_number })}>
                        Resolve
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </ContentCard>
      )}

      {activeNav === 'audit' && (
        <ContentCard category="COMPLIANCE" title="Recent Audit Logs">
          {logs.length === 0 ? (
            <EmptyState title="No audit logs yet" description="Privileged actions will be logged here." />
          ) : (
            <div className="space-y-2">
              {logs.map((l) => (
                <div key={l.id} className="text-xs py-2 border-b border-slate-100 flex flex-wrap justify-between gap-2">
                  <span className="font-mono font-semibold text-slate-800">{l.action} ({l.target_table})</span>
                  <span className="text-slate-400">{new Date(l.created_at).toLocaleString()}</span>
                </div>
              ))}
            </div>
          )}
        </ContentCard>
      )}

      <Modal open={Boolean(resolveDispute)} title={`Resolve ${resolveDispute?.dispute_number || ''}`} onClose={() => setResolveDispute(null)}>
        <form onSubmit={handleResolveDispute} className="space-y-4">
          <FormField label="Resolution Outcome">
            <Dropdown value={resolveStatus} onChange={(e) => setResolveStatus(e.target.value as 'resolved' | 'closed')} className="w-full">
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
            </Dropdown>
          </FormField>
          <FormField label="Resolution Notes (min 5 characters)">
            <textarea
              required
              minLength={5}
              rows={3}
              value={resolutionNotes}
              onChange={(e) => setResolutionNotes(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setResolveDispute(null)}>Cancel</Button>
            <Button type="submit">Confirm Resolution</Button>
          </div>
        </form>
      </Modal>
    </DashboardLayout>
  );
};
