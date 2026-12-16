import React, { useEffect, useState } from 'react';
import { ClipboardList, LayoutDashboard, Package, Plus, ShoppingBag } from 'lucide-react';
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
  StatCard,
  StatusBadge,
} from '../../components/ui/DesignSystem';
import { api } from '../../services/api';
import { Order, PartRequest, SupplierListing } from '../../types';

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
  { id: 'inventory', label: 'Inventory & Stock', icon: <Package className="w-4 h-4" /> },
  { id: 'requests', label: 'Incoming Requests', icon: <ClipboardList className="w-4 h-4" /> },
  { id: 'orders', label: 'Orders', icon: <ShoppingBag className="w-4 h-4" /> },
];

export const SupplierDashboard: React.FC = () => {
  const [activeNav, setActiveNav] = useState('overview');
  const [listings, setListings] = useState<SupplierListing[]>([]);
  const [requests, setRequests] = useState<PartRequest[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [title, setTitle] = useState('');
  const [partNumber, setPartNumber] = useState('');
  const [brand, setBrand] = useState('');
  const [category, setCategory] = useState('bearings');
  const [unitPrice, setUnitPrice] = useState('420');
  const [stockQuantity, setStockQuantity] = useState('12');
  const [weightKg, setWeightKg] = useState('0.5');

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
      setRequests(reqRes.data.data || []);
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

  const handleConfirmStock = async (id: string) => {
    try {
      await api.post(`/supplier/listings/${id}/confirm-stock`);
      setNotice('Stock freshness confirmed.');
      fetchAll();
    } catch {
      setError('Could not confirm stock');
    }
  };

  const handleQuickQuote = async (reqItem: PartRequest) => {
    try {
      await api.post(`/part-requests/${reqItem.id}/quotations`, {
        offeredPartTitle: reqItem.part_title,
        offeredPartNumber: reqItem.part_number || 'OEM-STD',
        offeredBrand: 'SKF',
        unitPrice: 400,
        quantityAvailable: reqItem.quantity,
        estimatedPrepMinutes: 15,
        estimatedPackageWeightKg: 1.5,
        estimatedDimensionsCm: { length: 20, width: 20, height: 10 },
        validUntil: new Date(Date.now() + 4 * 3600000).toISOString(),
      });
      setNotice(`Quotation submitted for ${reqItem.request_number}`);
      fetchAll();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      setError(msg || 'Quotation submission failed');
    }
  };

  const handleOrderStatus = async (orderId: string, status: 'preparing' | 'ready_for_pickup') => {
    try {
      await api.patch(`/orders/${orderId}/status`, { status });
      setNotice(`Order updated to ${status}`);
      fetchAll();
    } catch {
      setError('Status update failed');
    }
  };

  return (
    <DashboardLayout navItems={NAV_ITEMS} activeNav={activeNav} onSelectNav={setActiveNav}>
      <PageHeading
        eyebrow="SUPPLIER OPERATIONS"
        title="Inventory, Quotations & Order Fulfilment"
        subtitle="Keep stock levels fresh, respond to urgent factory requests, and dispatch parts."
      />

      {error && <div className="mb-4"><ErrorState message={error} onRetry={fetchAll} /></div>}
      {notice && <div className="mb-4 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium">{notice}</div>}
      {loading && <LoadingState />}

      {activeNav === 'overview' && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
          <StatCard label="Active Listings" value={listings.length} tone="blue" />
          <StatCard label="Incoming Requests" value={requests.length} tone="pink" />
          <StatCard label="Pending Fulfilment" value={orders.filter((o) => ['confirmed', 'preparing'].includes(o.status)).length} tone="white" />
          <StatCard label="Completed Orders" value={orders.filter((o) => o.status === 'completed').length} tone="green" />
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
              listings.map((item) => (
                <ContentCard key={item.id} category={item.category} title={item.title}>
                  <div className="flex items-center justify-between gap-4">
                    <div className="text-xs font-mono text-slate-600">
                      {item.part_number} • ₹{item.unit_price} • Stock: {item.stock_quantity}
                    </div>
                    <Button size="sm" variant="secondary" onClick={() => handleConfirmStock(item.id)}>
                      Confirm Stock
                    </Button>
                  </div>
                </ContentCard>
              ))
            )}
          </div>
        </div>
      )}

      {activeNav === 'requests' && (
        <div className="space-y-4">
          {requests.length === 0 ? (
            <EmptyState title="No incoming requests" description="Urgent factory spare-part requests will appear here." />
          ) : (
            requests.map((r) => (
              <ContentCard key={r.id} category={r.request_number} title={`${r.part_title} (x${r.quantity})`}>
                <div className="flex items-center justify-between gap-4">
                  <StatusBadge status={r.urgency} />
                  <Button size="sm" onClick={() => handleQuickQuote(r)}>Submit Quotation</Button>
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
                <div className="flex items-center justify-between gap-4">
                  <StatusBadge status={o.status} />
                  <div className="flex gap-2">
                    {o.status === 'confirmed' && <Button size="sm" onClick={() => handleOrderStatus(o.id, 'preparing')}>Start Preparing</Button>}
                    {o.status === 'preparing' && <Button size="sm" onClick={() => handleOrderStatus(o.id, 'ready_for_pickup')}>Ready for Pickup</Button>}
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
