import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Camera,
  ClipboardList,
  Clock,
  FileText,
  LayoutDashboard,
  MapPin,
  PackageCheck,
  Plus,
  Search,
  ShieldAlert,
  Star,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import {
  Button,
  ContentCard,
  Dropdown,
  EmptyState,
  ErrorState,
  FormField,
  Modal,
  PageHeading,
  SearchBar,
  SkeletonCards,
  StatCard,
  StatusBadge,
} from '../../components/ui/DesignSystem';
import { DeliveryPipelineAnimation } from '../../components/ui/DeliveryPipelineAnimation';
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
  const [radiusKm, setRadiusKm] = useState('50');
  const [listings, setListings] = useState<SupplierListing[]>([]);
  const [requests, setRequests] = useState<PartRequest[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [quotesView, setQuotesView] = useState<{ requestId: string; quotes: Quotation[] } | null>(null);
  const [loading, setLoading] = useState(false);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Smart Part Finder (OCR with mandatory human confirmation)
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrDraft, setOcrDraft] = useState<{
    partNumber: string;
    brand: string;
    extractedText: string;
  } | null>(null);

  // Create Request form
  const [partTitle, setPartTitle] = useState('');
  const [partNumber, setPartNumber] = useState('');
  const [reqCategory, setReqCategory] = useState('bearings');
  const [quantity, setQuantity] = useState('2');
  const [urgency, setUrgency] = useState<'normal' | 'urgent' | 'production_stopping'>('urgent');
  const [reqRadiusKm, setReqRadiusKm] = useState('50');

  // Complete / Downtime modal
  const [completeOrder, setCompleteOrder] = useState<Order | null>(null);
  const [downtimeSavedMins, setDowntimeSavedMins] = useState('120');

  // Dispute modal
  const [disputeOrder, setDisputeOrder] = useState<Order | null>(null);
  const [disputeCategory, setDisputeCategory] = useState('wrong_part');
  const [disputeDesc, setDisputeDesc] = useState('');

  // Review modal
  const [reviewOrder, setReviewOrder] = useState<Order | null>(null);
  const [reviewTarget, setReviewTarget] = useState<'supplier' | 'driver'>('supplier');
  const [reviewRating, setReviewRating] = useState('5');
  const [reviewComment, setReviewComment] = useState('');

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

  const runSearch = async (qVal = query, catVal = category, radVal = radiusKm) => {
    setSearching(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (qVal) params.set('q', qVal);
      if (catVal) params.set('category', catVal);
      if (radVal) params.set('radiusKm', radVal);
      const res = await api.get(`/parts/search?${params.toString()}`);
      setListings(res.data.data || []);
    } catch {
      setError('Search failed');
    } finally {
      setSearching(false);
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    runSearch();
  };

  const handleNameplateUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setOcrLoading(true);
    setError('');
    try {
      const fd = new FormData();
      fd.append('image', file);
      const res = await api.post('/parts/smart-identify', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const d = res.data.data;
      setOcrDraft({
        partNumber: d.suggestedPartNumber || '',
        brand: d.suggestedBrand || '',
        extractedText: d.extractedText || '',
      });
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      setError(msg || 'Nameplate scan failed');
    } finally {
      setOcrLoading(false);
      e.target.value = '';
    }
  };

  const confirmOcrSearch = () => {
    if (!ocrDraft) return;
    const term = ocrDraft.partNumber || ocrDraft.brand;
    setQuery(term);
    setPartNumber(ocrDraft.partNumber);
    if (ocrDraft.brand) setPartTitle(`${ocrDraft.brand} ${ocrDraft.partNumber}`.trim());
    setOcrDraft(null);
    runSearch(term, category, radiusKm);
    setNotice('Nameplate part number confirmed and searched.');
  };

  const handleDirectOrder = async (listing: SupplierListing) => {
    setError('');
    try {
      await api.post('/orders', {
        supplierListingId: listing.id,
        quantity: 1,
        urgency: 'urgent',
        idempotencyKey: `dir-${listing.id}-${Date.now()}`,
      });
      setNotice(`Direct order placed for ${listing.title}!`);
      setActiveNav('orders');
      fetchAll();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      setError(msg || 'Could not place direct order');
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
        searchRadiusKm: Number(reqRadiusKm),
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

  const handleCompleteOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completeOrder) return;
    try {
      await api.patch(`/orders/${completeOrder.id}/status`, {
        status: 'completed',
        reportedDowntimeSavedMinutes: Number(downtimeSavedMins) || 0,
      });
      setNotice(`Order ${completeOrder.order_number} marked completed (${downtimeSavedMins}m downtime saved).`);
      setCompleteOrder(null);
      fetchAll();
    } catch {
      setError('Failed to complete order');
    }
  };

  const handleRaiseDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disputeOrder) return;
    setError('');
    try {
      await api.post('/disputes', {
        orderId: disputeOrder.id,
        category: disputeCategory,
        description: disputeDesc,
      });
      setNotice(`Dispute submitted for ${disputeOrder.order_number}. Admin will review shortly.`);
      setDisputeOrder(null);
      setDisputeDesc('');
      fetchAll();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      setError(msg || 'Failed to submit dispute');
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewOrder) return;
    setError('');
    try {
      await api.post('/reviews', {
        orderId: reviewOrder.id,
        targetType: reviewTarget,
        rating: Number(reviewRating),
        comment: reviewComment,
      });
      setNotice(`Thank you! ${reviewTarget} rating recorded.`);
      setReviewOrder(null);
      setReviewComment('');
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      setError(msg || 'Could not submit review');
    }
  };

  const totalDowntimeSavedHours = (
    orders.reduce((sum, o) => sum + (o.reported_downtime_saved_minutes || 0), 0) / 60
  ).toFixed(1);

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
        subtitle="Locate verified nearby inventory, compare supplier quotes, and track OTP-secured deliveries."
      />

      {error && <div className="mb-4"><ErrorState message={error} onRetry={fetchAll} /></div>}
      {notice && (
        <div className="mb-4 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium">
          {notice}
        </div>
      )}

      {activeNav === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
            <StatCard label="Total Requests" value={requests.length} tone="blue" icon={<FileText className="w-5 h-5" />} />
            <StatCard label="Urgent Requests" value={requests.filter((r) => r.urgency !== 'normal').length} tone="pink" />
            <StatCard label="In-Transit Orders" value={orders.filter((o) => ['confirmed', 'preparing', 'ready_for_pickup', 'in_transit'].includes(o.status)).length} tone="white" />
            <StatCard label="Downtime Saved" value={`${totalDowntimeSavedHours} hrs`} tone="green" icon={<Clock className="w-5 h-5 text-emerald-700" />} />
          </div>
          <div className="grid md:grid-cols-2 gap-6">
            <ContentCard category="QUICK ACTIONS" title="Start Procurement" tone="blue">
              <p className="text-sm text-slate-600 mb-4">
                Search local supplier stock by MPN or nameplate scan, or broadcast an urgent RFQ immediately.
              </p>
              <div className="flex flex-wrap gap-3">
                <Button onClick={() => setActiveNav('search')}>Search Spare Parts</Button>
                <Button variant="secondary" onClick={() => setActiveNav('requests')}>Create Urgent Request</Button>
              </div>
            </ContentCard>
            <ContentCard category="RECENT ORDERS" title="Latest Fulfilment Status">
              {loading ? (
                <SkeletonCards count={1} />
              ) : orders.length === 0 ? (
                <p className="text-sm text-slate-500">No orders placed yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {orders.slice(0, 3).map((o) => (
                    <div key={o.id} className="flex items-center justify-between gap-2 text-sm py-1.5 border-b border-slate-100 last:border-0">
                      <span className="font-medium truncate">{o.item_snapshot.title}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        <StatusBadge status={o.status} />
                        {o.delivery?.id && (
                          <button
                            type="button"
                            onClick={() => navigate(`/track/${o.delivery!.id}`)}
                            className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                          >
                            Track
                          </button>
                        )}
                      </div>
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
          <ContentCard category="DISCOVERY & SMART PART FINDER" title="Search Nearby Verified Suppliers">
            <form onSubmit={handleSearch} className="flex flex-col sm:flex-row flex-wrap gap-3">
              <SearchBar value={query} onChange={setQuery} placeholder="Part name, MPN (e.g. 6205-2RS), or brand..." />
              <Dropdown value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="">All Categories</option>
                <option value="bearings">Bearings</option>
                <option value="belts_chains">Belts &amp; Chains</option>
                <option value="motors">Motors</option>
                <option value="valves">Valves</option>
                <option value="sensors">Sensors</option>
                <option value="pumps">Pumps</option>
                <option value="hydraulics">Hydraulics</option>
                <option value="pneumatics">Pneumatics</option>
              </Dropdown>
              <Dropdown value={radiusKm} onChange={(e) => setRadiusKm(e.target.value)}>
                <option value="15">Within 15 km</option>
                <option value="50">Within 50 km</option>
                <option value="100">Within 100 km</option>
                <option value="250">Within 250 km</option>
              </Dropdown>
              <Button type="submit" loading={searching}>Search Stock</Button>
              <label className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer transition-colors">
                <Camera className="w-4 h-4 text-blue-700" />
                {ocrLoading ? 'Scanning...' : 'Scan Nameplate'}
                <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handleNameplateUpload} />
              </label>
            </form>

            {ocrDraft && (
              <div className="mt-4 p-4 rounded-2xl bg-blue-50 border border-blue-200 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-blue-800">
                    OCR Suggestion — Human Confirmation Required
                  </div>
                  <button type="button" onClick={() => setOcrDraft(null)} className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer">
                    Dismiss
                  </button>
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <FormField label="Confirm Part Number (MPN)">
                    <input
                      value={ocrDraft.partNumber}
                      onChange={(e) => setOcrDraft({ ...ocrDraft, partNumber: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-blue-300 bg-white text-sm font-mono"
                    />
                  </FormField>
                  <FormField label="Confirm Brand">
                    <input
                      value={ocrDraft.brand}
                      onChange={(e) => setOcrDraft({ ...ocrDraft, brand: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-blue-300 bg-white text-sm"
                    />
                  </FormField>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-600">Verify extracted specs before searching or ordering.</span>
                  <Button size="sm" onClick={confirmOcrSearch}>Confirm &amp; Search</Button>
                </div>
              </div>
            )}
          </ContentCard>

          {searching ? (
            <SkeletonCards count={4} />
          ) : listings.length === 0 ? (
            <EmptyState title="No matching stock displayed" description="Run a search above or scan a nameplate to discover verified nearby supplier inventory." />
          ) : (
            <div className="grid md:grid-cols-2 gap-5">
              {listings.map((item) => (
                <ContentCard key={item.id} category={item.category} title={item.title} action={<StatusBadge status={item.freshnessStatus || 'fresh'} />}>
                  <div className="space-y-3 text-sm">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="font-mono text-xs text-slate-500">MPN: {item.part_number} • {item.brand}</div>
                        <div className="text-lg font-bold text-slate-900 mt-1">₹{item.unit_price} <span className="text-xs font-normal text-slate-500">/ unit</span></div>
                      </div>
                      {item.distanceKm != null && (
                        <span className="px-2.5 py-1 rounded-full bg-slate-100 text-xs font-semibold text-slate-700">
                          {item.distanceKm} km away
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span>{item.stock_quantity} in stock</span>
                      <span>• {item.organisations?.name}</span>
                      {item.organisations?.avg_rating != null && (
                        <span>• {item.organisations.avg_rating} ★</span>
                      )}
                    </div>
                    <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-2">
                      <Button size="sm" onClick={() => handleDirectOrder(item)}>Order 1 Unit Now</Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setPartTitle(item.title);
                          setPartNumber(item.part_number);
                          setReqCategory(item.category);
                          setActiveNav('requests');
                        }}
                      >
                        Request Quote
                      </Button>
                    </div>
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
              <div className="grid grid-cols-2 gap-2">
                <FormField label="Urgency">
                  <Dropdown value={urgency} onChange={(e) => setUrgency(e.target.value as typeof urgency)} className="w-full">
                    <option value="normal">Normal</option>
                    <option value="urgent">Urgent</option>
                    <option value="production_stopping">Production Stopping</option>
                  </Dropdown>
                </FormField>
                <FormField label="Radius (km)">
                  <Dropdown value={reqRadiusKm} onChange={(e) => setReqRadiusKm(e.target.value)} className="w-full">
                    <option value="25">25 km</option>
                    <option value="50">50 km</option>
                    <option value="100">100 km</option>
                    <option value="250">250 km</option>
                  </Dropdown>
                </FormField>
              </div>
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
              <ContentCard category="QUOTATION COMPARISON" title="Compare Supplier Quotes Side-by-Side" tone="pink">
                {quotesView.quotes.length === 0 ? (
                  <p className="text-sm text-slate-500">No quotations found.</p>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                    <table className="w-full text-left border-collapse text-xs sm:text-sm">
                      <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                        <tr>
                          <th className="px-3.5 py-2.5">Supplier &amp; Reliability</th>
                          <th className="px-3.5 py-2.5">Part / Type</th>
                          <th className="px-3.5 py-2.5">Unit Price</th>
                          <th className="px-3.5 py-2.5">Prep Time</th>
                          <th className="px-3.5 py-2.5 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {quotesView.quotes.map((q) => (
                          <tr key={q.id} className="hover:bg-blue-50/30">
                            <td className="px-3.5 py-3">
                              <div className="font-bold text-slate-900">{q.organisations?.name || 'Supplier'}</div>
                              <div className="text-xs text-slate-500">
                                {q.organisations?.avg_rating ?? 5} ★
                                {q.organisations?.fulfilment_rate_pct != null ? ` • ${q.organisations.fulfilment_rate_pct}% fulfilment` : ''}
                              </div>
                            </td>
                            <td className="px-3.5 py-3">
                              <div className="font-mono text-xs text-slate-700">{q.offered_part_number}</div>
                              {q.is_alternative_part ? (
                                <span className="inline-block mt-0.5 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-semibold">
                                  Alternative Equivalent
                                </span>
                              ) : (
                                <span className="text-[11px] text-emerald-700 font-medium">Exact OEM Match</span>
                              )}
                            </td>
                            <td className="px-3.5 py-3 font-bold text-slate-900">₹{q.unit_price}</td>
                            <td className="px-3.5 py-3 text-slate-600">{q.estimated_prep_minutes} min</td>
                            <td className="px-3.5 py-3 text-right">
                              {q.status === 'submitted' && (
                                <Button size="sm" onClick={() => handleAcceptQuote(q.id)}>Select &amp; Order</Button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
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
                <div className="space-y-4">
                  <DeliveryPipelineAnimation status={o.status} compact />

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="text-sm text-slate-600">
                        Total: <span className="font-bold text-slate-900">₹{o.pricing.totalAmount}</span>
                        {o.reported_downtime_saved_minutes ? (
                          <span className="ml-3 text-xs text-emerald-700 font-semibold">
                            • {o.reported_downtime_saved_minutes} min downtime saved
                          </span>
                        ) : null}
                      </div>
                      {o.delivery?.delivery_otp_plain && ['picked_up', 'in_transit'].includes(o.delivery.status) && (
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900">
                          <span>Delivery OTP (share with driver at factory gate):</span>
                          <strong className="font-mono text-sm tracking-widest">{o.delivery.delivery_otp_plain}</strong>
                        </div>
                      )}
                      {o.delivery?.status === 'assigned' && (
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-xl bg-slate-100 border border-slate-200 text-xs text-slate-600">
                          Driver assigned — Delivery OTP will unlock once driver picks up from supplier.
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={o.status} />
                      {o.delivery?.id && (
                        <Button size="sm" variant="secondary" onClick={() => navigate(`/track/${o.delivery!.id}`)}>
                          <MapPin className="w-3.5 h-3.5" /> Track Live
                        </Button>
                      )}
                      {o.status === 'delivered' && (
                        <Button size="sm" onClick={() => setCompleteOrder(o)}>Confirm Receipt</Button>
                      )}
                      {['delivered', 'completed'].includes(o.status) && (
                        <Button size="sm" variant="secondary" onClick={() => setReviewOrder(o)}>
                          <Star className="w-3.5 h-3.5" /> Rate
                        </Button>
                      )}
                      {['in_transit', 'delivered'].includes(o.status) && (
                        <Button size="sm" variant="danger" onClick={() => setDisputeOrder(o)}>
                          <ShieldAlert className="w-3.5 h-3.5" /> Dispute
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              </ContentCard>
            ))
          )}
        </div>
      )}

      {/* Confirm Receipt & Downtime Saved Modal */}
      <Modal open={Boolean(completeOrder)} title="Confirm Part Receipt" onClose={() => setCompleteOrder(null)}>
        <form onSubmit={handleCompleteOrder} className="space-y-4">
          <p className="text-xs text-slate-600">
            Confirming receipt for <strong className="font-mono">{completeOrder?.order_number}</strong>. Log estimated production downtime avoided:
          </p>
          <FormField label="Downtime Saved (minutes)">
            <input
              type="number"
              min={0}
              required
              value={downtimeSavedMins}
              onChange={(e) => setDowntimeSavedMins(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setCompleteOrder(null)}>Cancel</Button>
            <Button type="submit">Complete Order</Button>
          </div>
        </form>
      </Modal>

      {/* Dispute Modal */}
      <Modal open={Boolean(disputeOrder)} title="Raise Order Dispute" onClose={() => setDisputeOrder(null)}>
        <form onSubmit={handleRaiseDispute} className="space-y-4">
          <FormField label="Dispute Category">
            <Dropdown value={disputeCategory} onChange={(e) => setDisputeCategory(e.target.value)} className="w-full">
              <option value="wrong_part">Wrong Part Delivered</option>
              <option value="damaged_in_transit">Damaged in Transit</option>
              <option value="delayed_delivery">Delayed Delivery</option>
              <option value="missing_quantity">Missing Quantity</option>
              <option value="payment_issue">Payment / Invoice Issue</option>
              <option value="other">Other</option>
            </Dropdown>
          </FormField>
          <FormField label="Description (min 10 characters)">
            <textarea
              required
              minLength={10}
              rows={3}
              value={disputeDesc}
              onChange={(e) => setDisputeDesc(e.target.value)}
              placeholder="Describe the issue clearly for platform admin review..."
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setDisputeOrder(null)}>Cancel</Button>
            <Button type="submit" variant="danger">Submit Dispute</Button>
          </div>
        </form>
      </Modal>

      {/* Review Modal */}
      <Modal open={Boolean(reviewOrder)} title="Rate Fulfillment Partner" onClose={() => setReviewOrder(null)}>
        <form onSubmit={handleSubmitReview} className="space-y-4">
          <FormField label="Who are you rating?">
            <Dropdown value={reviewTarget} onChange={(e) => setReviewTarget(e.target.value as 'supplier' | 'driver')} className="w-full">
              <option value="supplier">Supplier (Part Quality &amp; Prep)</option>
              <option value="driver">Driver (Delivery Speed &amp; Handoff)</option>
            </Dropdown>
          </FormField>
          <FormField label="Rating (1 to 5 Stars)">
            <Dropdown value={reviewRating} onChange={(e) => setReviewRating(e.target.value)} className="w-full">
              <option value="5">5 ★ — Excellent</option>
              <option value="4">4 ★ — Good</option>
              <option value="3">3 ★ — Average</option>
              <option value="2">2 ★ — Poor</option>
              <option value="1">1 ★ — Unacceptable</option>
            </Dropdown>
          </FormField>
          <FormField label="Feedback (optional)">
            <textarea
              rows={2}
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setReviewOrder(null)}>Cancel</Button>
            <Button type="submit">Submit Rating</Button>
          </div>
        </form>
      </Modal>
    </DashboardLayout>
  );
};
