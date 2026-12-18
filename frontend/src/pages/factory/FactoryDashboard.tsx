import React, { useEffect, useState } from 'react';
import { AlertCircle, ClipboardList, FileText, LayoutDashboard, PackageCheck, Plus, Search } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import {
  Button,
  ContentCard,
  Dropdown,
  EmptyState,
  ErrorState,
  FormField,
  LoadingState,
  PageHeading,
  SearchBar,
  StatCard,
  StatusBadge,
} from '../../components/ui/DesignSystem';
import { api } from '../../services/api';
import { Order, PartRequest, Quotation, SupplierListing } from '../../types';

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
  { id: 'search', label: 'Spare-Part Search', icon: <Search className="w-4 h-4" /> },
  { id: 'requests', label: 'Create Request & Quotes', icon: <ClipboardList className="w-4 h-4" /> },
  { id: 'sos', label: 'SOS Broadcast', icon: <AlertCircle className="w-4 h-4 text-red-600" /> },
  { id: 'orders', label: 'Orders & Tracking', icon: <PackageCheck className="w-4 h-4" /> },
];

export const FactoryDashboard: React.FC = () => {
  const [activeNav, setActiveNav] = useState('overview');
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [listings, setListings] = useState<SupplierListing[]>([]);
  const [requests, setRequests] = useState<PartRequest[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [quotesView, setQuotesView] = useState<{ requestId: string; quotes: Quotation[] } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [partTitle, setPartTitle] = useState('');
  const [partNumber, setPartNumber] = useState('');
  const [reqCategory, setReqCategory] = useState('bearings');
  const [quantity, setQuantity] = useState('2');
  const [urgency, setUrgency] = useState<'normal' | 'urgent' | 'production_stopping'>('urgent');

  const fetchAll = async () => {
    setLoading(true);
    setError('');
    try {
      const [reqRes, ordRes] = await Promise.all([api.get('/part-requests'), api.get('/orders')]);
      setRequests(reqRes.data.data || []);
      setOrders(ordRes.data.data || []);
    } catch {
      setError('Unable to load factory workspace data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (query) params.set('q', query);
      if (category) params.set('category', category);
      const res = await api.get(`/parts/search?${params.toString()}`);
      setListings(res.data.data || []);
    } catch {
      setError('Search failed');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      const requiredBy = new Date(Date.now() + 6 * 3600000).toISOString();
      const res = await api.post('/part-requests', {
        partTitle,
        partNumber: partNumber || null,
        category: reqCategory,
        quantity: Number(quantity),
        urgency,
        requiredBy,
      });
      setNotice(
        `Request ${res.data.data.partRequest.request_number} broadcast to ${res.data.data.notifiedSuppliersCount} verified suppliers.`
      );
      setPartTitle('');
      setPartNumber('');
      fetchAll();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      setError(msg || 'Failed to create part request');
    }
  };

  const loadQuotes = async (requestId: string) => {
    try {
      const res = await api.get(`/part-requests/${requestId}/quotations`);
      setQuotesView({ requestId, quotes: res.data.data.quotations || [] });
    } catch {
      setError('Failed to fetch quotations');
    }
  };

  const handleAcceptQuote = async (quotationId: string) => {
    setError('');
    try {
      await api.post('/orders', { quotationId, idempotencyKey: `ord-${quotationId}-${Date.now()}` });
      setNotice('Quotation selected and order confirmed!');
      setQuotesView(null);
      setActiveNav('orders');
      fetchAll();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      setError(msg || 'Order creation failed');
    }
  };

  const handleCompleteOrder = async (orderId: string) => {
    try {
      await api.patch(`/orders/${orderId}/status`, { status: 'completed', reportedDowntimeSavedMinutes: 120 });
      setNotice('Order completed and downtime saved recorded.');
      fetchAll();
    } catch {
      setError('Failed to complete order');
    }
  };

  return (
    <DashboardLayout
      navItems={NAV_ITEMS}
      activeNav={activeNav}
      onSelectNav={(id) => {
        if (id === 'sos') {
          navigate('/sos');
          return;
        }
        setActiveNav(id);
      }}
    >
      <PageHeading
        eyebrow="FACTORY MAINTENANCE PORTAL"
        title="Spare-Part Discovery & Procurement"
        subtitle="Locate verified nearby inventory, broadcast urgent requests, and track deliveries."
      />

      {error && <div className="mb-4"><ErrorState message={error} onRetry={fetchAll} /></div>}
      {notice && (
        <div className="mb-4 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium">
          {notice}
        </div>
      )}

      {activeNav === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
            <StatCard label="Total Requests" value={requests.length} tone="blue" icon={<FileText className="w-5 h-5" />} />
            <StatCard label="Urgent Requests" value={requests.filter((r) => r.urgency !== 'normal').length} tone="pink" />
            <StatCard label="Active Orders" value={orders.filter((o) => !['completed', 'cancelled'].includes(o.status)).length} tone="white" />
            <StatCard label="Completed" value={orders.filter((o) => o.status === 'completed').length} tone="green" />
          </div>
          <div className="grid md:grid-cols-2 gap-6">
            <ContentCard category="QUICK ACTIONS" title="Start Procurement" tone="blue">
              <p className="text-sm text-slate-600 mb-4">
                Search local supplier stock or broadcast an urgent spare-part request immediately.
              </p>
              <div className="flex flex-wrap gap-3">
                <Button onClick={() => setActiveNav('search')}>Search Spare Parts</Button>
                <Button variant="secondary" onClick={() => setActiveNav('requests')}>Create Urgent Request</Button>
              </div>
            </ContentCard>
            <ContentCard category="RECENT ORDERS" title="Latest Fulfilment Status">
              {orders.length === 0 ? (
                <p className="text-sm text-slate-500">No orders placed yet.</p>
              ) : (
                <div className="space-y-2">
                  {orders.slice(0, 3).map((o) => (
                    <div key={o.id} className="flex items-center justify-between text-sm py-1.5 border-b border-slate-100 last:border-0">
                      <span className="font-medium">{o.item_snapshot.title}</span>
                      <StatusBadge status={o.status} />
                    </div>
                  ))}
                </div>
              )}
            </ContentCard>
          </div>
        </div>
      )}

      {activeNav === 'search' && (
        <div className="space-y-6">
          <ContentCard category="DISCOVERY" title="Search Nearby Verified Suppliers">
            <form onSubmit={handleSearch} className="flex flex-wrap gap-3">
              <SearchBar value={query} onChange={setQuery} placeholder="Part name, MPN (e.g. 6205-2RS), or brand..." />
              <Dropdown value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="">All Categories</option>
                <option value="bearings">Bearings</option>
                <option value="belts_chains">Belts &amp; Chains</option>
                <option value="motors">Motors</option>
                <option value="valves">Valves</option>
                <option value="sensors">Sensors</option>
              </Dropdown>
              <Button type="submit">Search Stock</Button>
            </form>
          </ContentCard>

          {loading ? (
            <LoadingState />
          ) : listings.length === 0 ? (
            <EmptyState title="No matching stock displayed" description="Run a search above to discover verified nearby supplier inventory." />
          ) : (
            <div className="grid md:grid-cols-2 gap-5">
              {listings.map((item) => (
                <ContentCard key={item.id} category={item.category} title={item.title}>
                  <div className="flex items-center justify-between text-sm">
                    <div>
                      <div className="font-mono text-xs text-slate-500">MPN: {item.part_number} • {item.brand}</div>
                      <div className="text-lg font-bold text-slate-900 mt-1">₹{item.unit_price}</div>
                      <div className="text-xs text-slate-500">{item.stock_quantity} available • {item.organisations?.name}</div>
                    </div>
                    <StatusBadge status={item.freshnessStatus || 'fresh'} />
                  </div>
                </ContentCard>
              ))}
            </div>
          )}
        </div>
      )}

      {activeNav === 'requests' && (
        <div className="grid lg:grid-cols-3 gap-6">
          <ContentCard category="NEW RFQ" title="Create Part Request" tone="blue">
            <form onSubmit={handleCreateRequest} className="space-y-3">
              <FormField label="Part Name">
                <input required value={partTitle} onChange={(e) => setPartTitle(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white" />
              </FormField>
              <FormField label="Part Number / MPN">
                <input value={partNumber} onChange={(e) => setPartNumber(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono bg-white" />
              </FormField>
              <div className="grid grid-cols-2 gap-2">
                <FormField label="Category">
                  <Dropdown value={reqCategory} onChange={(e) => setReqCategory(e.target.value)} className="w-full">
                    <option value="bearings">Bearings</option>
                    <option value="belts_chains">Belts &amp; Chains</option>
                    <option value="motors">Motors</option>
                    <option value="valves">Valves</option>
                    <option value="sensors">Sensors</option>
                  </Dropdown>
                </FormField>
                <FormField label="Quantity">
                  <input type="number" min={1} required value={quantity} onChange={(e) => setQuantity(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white" />
                </FormField>
              </div>
              <FormField label="Urgency">
                <Dropdown value={urgency} onChange={(e) => setUrgency(e.target.value as typeof urgency)} className="w-full">
                  <option value="normal">Normal</option>
                  <option value="urgent">Urgent</option>
                  <option value="production_stopping">Production Stopping</option>
                </Dropdown>
              </FormField>
              <Button type="submit" className="w-full"><Plus className="w-4 h-4" /> Broadcast Request</Button>
            </form>
          </ContentCard>

          <div className="lg:col-span-2 space-y-4">
            {requests.length === 0 ? (
              <EmptyState title="No requests yet" description="Broadcast a spare-part request to receive supplier quotations." />
            ) : (
              requests.map((r) => (
                <ContentCard key={r.id} category={r.request_number} title={`${r.part_title} (x${r.quantity})`}>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex gap-2">
                      <StatusBadge status={r.urgency} />
                      <StatusBadge status={r.status} />
                    </div>
                    {r.quotation_count > 0 && r.status !== 'ordered' && (
                      <Button size="sm" variant="secondary" onClick={() => loadQuotes(r.id)}>
                        Compare {r.quotation_count} Quotes
                      </Button>
                    )}
                  </div>
                </ContentCard>
              ))
            )}

            {quotesView && (
              <ContentCard category="QUOTATION COMPARISON" title="Select a Supplier Quotation" tone="pink">
                {quotesView.quotes.length === 0 ? (
                  <p className="text-sm text-slate-500">No quotations found.</p>
                ) : (
                  <div className="space-y-3">
                    {quotesView.quotes.map((q) => (
                      <div key={q.id} className="p-4 rounded-xl bg-white border border-slate-200 flex items-center justify-between gap-4">
                        <div>
                          <div className="font-bold text-sm">{q.organisations?.name}</div>
                          <div className="text-xs text-slate-500">
                            ₹{q.unit_price}/unit • Qty {q.quantity_available} • Prep {q.estimated_prep_minutes}m
                          </div>
                        </div>
                        {q.status === 'submitted' && (
                          <Button size="sm" onClick={() => handleAcceptQuote(q.id)}>Select &amp; Order</Button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </ContentCard>
            )}
          </div>
        </div>
      )}

      {activeNav === 'orders' && (
        <div className="space-y-4">
          {orders.length === 0 ? (
            <EmptyState title="No orders placed" description="Select a supplier quotation to create your first order." />
          ) : (
            orders.map((o) => (
              <ContentCard key={o.id} category={o.order_number} title={`${o.item_snapshot.title} (x${o.item_snapshot.quantity})`}>
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="text-sm text-slate-600">Total: <span className="font-bold text-slate-900">₹{o.pricing.totalAmount}</span></div>
                  <div className="flex items-center gap-3">
                    <StatusBadge status={o.status} />
                    {o.status === 'delivered' && (
                      <Button size="sm" onClick={() => handleCompleteOrder(o.id)}>Confirm Receipt</Button>
                    )}
                  </div>
                </div>
              </ContentCard>
            ))
          )}
        </div>
      )}
    </DashboardLayout>
  );
};
