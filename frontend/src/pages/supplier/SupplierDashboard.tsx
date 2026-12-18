import React, { useEffect, useState } from 'react';
import { ClipboardList, Edit3, LayoutDashboard, Package, Plus, ShoppingBag, Trash2 } from 'lucide-react';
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
import { DeliveryPipelineAnimation } from '../../components/ui/DeliveryPipelineAnimation';
import { api } from '../../services/api';
import { Order, PartRequest, SupplierListing } from '../../types';

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
  { id: 'inventory', label: 'Inventory & Stock', icon: <Package className="w-4 h-4" /> },
  { id: 'requests', label: 'Incoming Requests', icon: <ClipboardList className="w-4 h-4" /> },
  { id: 'orders', label: 'Orders', icon: <ShoppingBag className="w-4 h-4" /> },
];

const URGENCY_RANK: Record<string, number> = {
  production_stopping: 0,
  urgent: 1,
  normal: 2,
};

function computeFreshness(confirmedAt: string): 'fresh' | 'aging' | 'stale' {
  const hrs = (Date.now() - new Date(confirmedAt).getTime()) / 3600000;
  if (hrs <= 24) return 'fresh';
  if (hrs <= 168) return 'aging';
  return 'stale';
}

export const SupplierDashboard: React.FC = () => {
  const [activeNav, setActiveNav] = useState('overview');
  const [listings, setListings] = useState<SupplierListing[]>([]);
  const [requests, setRequests] = useState<PartRequest[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Add Listing state
  const [title, setTitle] = useState('');
  const [partNumber, setPartNumber] = useState('');
  const [brand, setBrand] = useState('');
  const [category, setCategory] = useState('bearings');
  const [unitPrice, setUnitPrice] = useState('420');
  const [stockQuantity, setStockQuantity] = useState('12');
  const [weightKg, setWeightKg] = useState('0.5');

  // Edit Listing Modal state
  const [editItem, setEditItem] = useState<SupplierListing | null>(null);
  const [editPrice, setEditPrice] = useState('');
  const [editStock, setEditStock] = useState('');

  // Quotation Modal state
  const [quoteReq, setQuoteReq] = useState<PartRequest | null>(null);
  const [quotePartNumber, setQuotePartNumber] = useState('');
  const [quoteBrand, setQuoteBrand] = useState('SKF');
  const [quotePrice, setQuotePrice] = useState('400');
  const [quoteQty, setQuoteQty] = useState('1');
  const [quotePrepMins, setQuotePrepMins] = useState('15');
  const [quoteAlt, setQuoteAlt] = useState(false);
  const [quoteNotes, setQuoteNotes] = useState('');

  const fetchAll = async () => {
    setLoading(true);
    setError('');
    try {
      const [listRes, reqRes, ordRes] = await Promise.all([
        api.get('/supplier/listings'),
        api.get('/part-requests'),
        api.get('/orders'),
      ]);
      setListings(listRes.data.data || []);
      const sortedReqs = (reqRes.data.data || []).sort(
        (a: PartRequest, b: PartRequest) => (URGENCY_RANK[a.urgency] ?? 3) - (URGENCY_RANK[b.urgency] ?? 3)
      );
      setRequests(sortedReqs);
      setOrders(ordRes.data.data || []);
    } catch {
      setError('Failed to load supplier data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const handleAddListing = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await api.post('/supplier/listings', {
        title,
        partNumber,
        brand,
        category,
        unitPrice: Number(unitPrice),
        stockQuantity: Number(stockQuantity),
        packageWeightKg: Number(weightKg),
        packageLengthCm: 12,
        packageWidthCm: 12,
        packageHeightCm: 8,
      });
      setNotice('Spare part listing published!');
      setTitle('');
      setPartNumber('');
      setBrand('');
      fetchAll();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      setError(msg || 'Failed to publish listing');
    }
  };

  const handleEditSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editItem) return;
    try {
      await api.patch(`/supplier/listings/${editItem.id}`, {
        unitPrice: Number(editPrice),
        stockQuantity: Number(editStock),
      });
      setNotice(`Updated ${editItem.title}`);
      setEditItem(null);
      fetchAll();
    } catch {
      setError('Failed to update listing');
    }
  };

  const handleDeleteListing = async (id: string) => {
    try {
      await api.delete(`/supplier/listings/${id}`);
      setNotice('Listing removed from catalog.');
      fetchAll();
    } catch {
      setError('Could not delete listing');
    }
  };

  const handleConfirmStock = async (id: string) => {
    try {
      await api.post(`/supplier/listings/${id}/confirm-stock`);
      setNotice('Stock freshness confirmed.');
      fetchAll();
    } catch {
      setError('Could not confirm stock');
    }
  };

  const openQuoteModal = (reqItem: PartRequest) => {
    setQuoteReq(reqItem);
    setQuotePartNumber(reqItem.part_number || 'OEM-STD');
    setQuoteBrand('SKF');
    setQuotePrice('400');
    setQuoteQty(String(reqItem.quantity));
    setQuotePrepMins('15');
    setQuoteAlt(false);
    setQuoteNotes('');
  };

  const handleSubmitQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quoteReq) return;
    try {
      await api.post(`/part-requests/${quoteReq.id}/quotations`, {
        offeredPartTitle: quoteReq.part_title,
        offeredPartNumber: quotePartNumber,
        offeredBrand: quoteBrand,
        isAlternativePart: quoteAlt,
        unitPrice: Number(quotePrice),
        quantityAvailable: Number(quoteQty),
        estimatedPrepMinutes: Number(quotePrepMins),
        estimatedPackageWeightKg: 1.5,
        estimatedDimensionsCm: { length: 20, width: 20, height: 10 },
        notes: quoteNotes,
        validUntil: new Date(Date.now() + 4 * 3600000).toISOString(),
      });
      setNotice(`Quotation submitted for ${quoteReq.request_number}`);
      setQuoteReq(null);
      fetchAll();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      setError(msg || 'Quotation submission failed');
    }
  };

  const handleOrderStatus = async (orderId: string, status: 'preparing' | 'ready_for_pickup') => {
    try {
      await api.patch(`/orders/${orderId}/status`, { status });
      setNotice(`Order updated to ${status.replace(/_/g, ' ')}`);
      fetchAll();
    } catch {
      setError('Status update failed');
    }
  };

  const fulfilledRevenue = orders
    .filter((o) => ['delivered', 'completed'].includes(o.status))
    .reduce((sum, o) => sum + Number(o.pricing?.partsSubtotal ?? o.pricing?.totalAmount ?? 0), 0);

  return (
    <DashboardLayout navItems={NAV_ITEMS} activeNav={activeNav} onSelectNav={setActiveNav}>
      <PageHeading
        eyebrow="SUPPLIER OPERATIONS"
        title="Inventory, Quotations & Order Fulfilment"
        subtitle="Keep stock levels fresh, respond to urgent factory requests, and dispatch parts with OTP verification."
      />

      {error && <div className="mb-4"><ErrorState message={error} onRetry={fetchAll} /></div>}
      {notice && <div className="mb-4 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium">{notice}</div>}
      {loading && <LoadingState />}

      {activeNav === 'overview' && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          <StatCard label="Active Listings" value={listings.length} tone="blue" />
          <StatCard label="Incoming Requests" value={requests.length} tone="pink" />
          <StatCard label="Pending Fulfilment" value={orders.filter((o) => ['confirmed', 'preparing'].includes(o.status)).length} tone="white" />
          <StatCard label="Fulfilled Revenue" value={`₹${fulfilledRevenue.toLocaleString()}`} tone="green" />
        </div>
      )}

      {activeNav === 'inventory' && (
        <div className="grid lg:grid-cols-3 gap-6">
          <ContentCard category="CATALOG" title="Add Spare Part" tone="blue">
            <form onSubmit={handleAddListing} className="space-y-3">
              <FormField label="Part Name"><input required value={title} onChange={(e) => setTitle(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white" /></FormField>
              <div className="grid grid-cols-2 gap-2">
                <FormField label="MPN"><input required value={partNumber} onChange={(e) => setPartNumber(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono bg-white" /></FormField>
                <FormField label="Brand"><input required value={brand} onChange={(e) => setBrand(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white" /></FormField>
              </div>
              <FormField label="Category">
                <Dropdown value={category} onChange={(e) => setCategory(e.target.value)} className="w-full">
                  <option value="bearings">Bearings</option>
                  <option value="belts_chains">Belts &amp; Chains</option>
                  <option value="motors">Motors</option>
                  <option value="valves">Valves</option>
                  <option value="sensors">Sensors</option>
                </Dropdown>
              </FormField>
              <div className="grid grid-cols-3 gap-2">
                <FormField label="Price (₹)"><input type="number" required value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} className="w-full px-2 py-2 rounded-xl border border-slate-300 text-sm bg-white" /></FormField>
                <FormField label="Qty"><input type="number" required value={stockQuantity} onChange={(e) => setStockQuantity(e.target.value)} className="w-full px-2 py-2 rounded-xl border border-slate-300 text-sm bg-white" /></FormField>
                <FormField label="Kg"><input type="number" step="0.1" required value={weightKg} onChange={(e) => setWeightKg(e.target.value)} className="w-full px-2 py-2 rounded-xl border border-slate-300 text-sm bg-white" /></FormField>
              </div>
              <Button type="submit" className="w-full"><Plus className="w-4 h-4" /> Publish Listing</Button>
            </form>
          </ContentCard>

          <div className="lg:col-span-2 space-y-4">
            {listings.length === 0 ? (
              <EmptyState title="No inventory published" description="Add spare parts on the left to start receiving factory orders." />
            ) : (
              listings.map((item) => {
                const freshness = computeFreshness(item.last_stock_confirmed_at);
                return (
                  <ContentCard key={item.id} category={item.category} title={item.title} action={<StatusBadge status={freshness} />}>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="text-xs font-mono text-slate-600">
                        {item.part_number} • ₹{item.unit_price} • Stock: {item.stock_quantity}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" variant="secondary" onClick={() => handleConfirmStock(item.id)}>
                          Confirm Stock
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setEditItem(item);
                            setEditPrice(String(item.unit_price));
                            setEditStock(String(item.stock_quantity));
                          }}
                        >
                          <Edit3 className="w-3.5 h-3.5" /> Edit
                        </Button>
                        <Button size="sm" variant="danger" onClick={() => handleDeleteListing(item.id)}>
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>
                  </ContentCard>
                );
              })
            )}
          </div>
        </div>
      )}

      {activeNav === 'requests' && (
        <div className="space-y-4">
          {requests.length === 0 ? (
            <EmptyState title="No incoming requests" description="Urgent factory spare-part requests will appear here sorted by urgency." />
          ) : (
            requests.map((r) => (
              <ContentCard key={r.id} category={r.request_number} title={`${r.part_title} (x${r.quantity})`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <StatusBadge status={r.urgency} />
                    {r.part_number && <span className="font-mono text-xs text-slate-500">{r.part_number}</span>}
                  </div>
                  <Button size="sm" onClick={() => openQuoteModal(r)}>Submit Quotation</Button>
                </div>
              </ContentCard>
            ))
          )}
        </div>
      )}

      {activeNav === 'orders' && (
        <div className="space-y-4">
          {orders.length === 0 ? (
            <EmptyState title="No orders yet" description="Accepted quotations convert into orders here." />
          ) : (
            orders.map((o) => (
              <ContentCard key={o.id} category={o.order_number} title={`${o.item_snapshot.title} (x${o.item_snapshot.quantity})`}>
                <div className="space-y-4">
                  <DeliveryPipelineAnimation status={o.status} compact />
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={o.status} />
                      {o.delivery?.pickup_otp_plain && ['assigned', 'en_route_to_pickup'].includes(o.delivery.status) && (
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                          <span>Pickup OTP (give to driver):</span>
                          <strong className="font-mono text-sm tracking-widest">{o.delivery.pickup_otp_plain}</strong>
                        </div>
                      )}
                    </div>
                    <div className="flex gap-2">
                      {o.status === 'confirmed' && <Button size="sm" onClick={() => handleOrderStatus(o.id, 'preparing')}>Start Preparing</Button>}
                      {o.status === 'preparing' && <Button size="sm" onClick={() => handleOrderStatus(o.id, 'ready_for_pickup')}>Ready for Pickup</Button>}
                    </div>
                  </div>
                </div>
              </ContentCard>
            ))
          )}
        </div>
      )}

      {/* Edit Listing Modal */}
      <Modal open={Boolean(editItem)} title={`Edit ${editItem?.title || 'Listing'}`} onClose={() => setEditItem(null)}>
        <form onSubmit={handleEditSave} className="space-y-4">
          <FormField label="Unit Price (₹)">
            <input type="number" min={0} required value={editPrice} onChange={(e) => setEditPrice(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </FormField>
          <FormField label="Stock Quantity">
            <input type="number" min={0} required value={editStock} onChange={(e) => setEditStock(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setEditItem(null)}>Cancel</Button>
            <Button type="submit">Save Changes</Button>
          </div>
        </form>
      </Modal>

      {/* Submit Quotation Modal */}
      <Modal open={Boolean(quoteReq)} title={`Quote for ${quoteReq?.request_number || ''}`} onClose={() => setQuoteReq(null)}>
        <form onSubmit={handleSubmitQuote} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Offered Part Number">
              <input required value={quotePartNumber} onChange={(e) => setQuotePartNumber(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono" />
            </FormField>
            <FormField label="Brand">
              <input required value={quoteBrand} onChange={(e) => setQuoteBrand(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            </FormField>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <FormField label="Unit Price (₹)">
              <input type="number" min={0} required value={quotePrice} onChange={(e) => setQuotePrice(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            </FormField>
            <FormField label="Qty Avail">
              <input type="number" min={1} required value={quoteQty} onChange={(e) => setQuoteQty(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            </FormField>
            <FormField label="Prep (min)">
              <input type="number" min={5} required value={quotePrepMins} onChange={(e) => setQuotePrepMins(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            </FormField>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input type="checkbox" checked={quoteAlt} onChange={(e) => setQuoteAlt(e.target.checked)} className="rounded" />
            Mark as Alternative Equivalent Part (requires factory engineer approval)
          </label>
          <FormField label="Notes (optional)">
            <input value={quoteNotes} onChange={(e) => setQuoteNotes(e.target.value)} placeholder="Warranty, pickup dock notes..." className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          </FormField>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setQuoteReq(null)}>Cancel</Button>
            <Button type="submit">Send Quotation</Button>
          </div>
        </form>
      </Modal>
    </DashboardLayout>
  );
};
