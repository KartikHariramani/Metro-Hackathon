import React, { useEffect, useState } from 'react';
import { LayoutDashboard, MapPin, Navigation, Route, Truck, Wallet } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import {
  Button,
  ContentCard,
  EmptyState,
  ErrorState,
  FormField,
  LoadingState,
  PageHeading,
  StatCard,
  StatusBadge,
} from '../../components/ui/DesignSystem';
import { DeliveryPipelineAnimation } from '../../components/ui/DeliveryPipelineAnimation';
import { api } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { DeliveryOfferItem, DriverRouteItem } from '../../types';

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
  { id: 'routes', label: 'My Routes', icon: <Route className="w-4 h-4" /> },
  { id: 'opportunities', label: 'Delivery Opportunities', icon: <Navigation className="w-4 h-4" /> },
  { id: 'active', label: 'Active Deliveries', icon: <Truck className="w-4 h-4" /> },
];

export const DriverDashboard: React.FC = () => {
  const { driver, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const [activeNav, setActiveNav] = useState('overview');
  const [offers, setOffers] = useState<DeliveryOfferItem[]>([]);
  const [routes, setRoutes] = useState<DriverRouteItem[]>([]);
  const [activeDeliveries, setActiveDeliveries] = useState<
    Array<{ id: string; status: string; pickup_zone_label: string; dropoff_zone_label: string; driver_payout_amount: number }>
  >([]);
  const [otpInputs, setOtpInputs] = useState<Record<string, string>>({});
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [originAddress, setOriginAddress] = useState('Hingna MIDC, Nagpur');
  const [destinationAddress, setDestinationAddress] = useState('Butibori MIDC via MIHAN');
  const [maxDetourKm, setMaxDetourKm] = useState('15');
  const [availableWeightKg, setAvailableWeightKg] = useState('200');

  const fetchAll = async () => {
    setLoading(true);
    setError('');
    try {
      const [offersRes, activeRes, routesRes] = await Promise.all([
        api.get('/deliveries/offers').catch(() => ({ data: { data: { offers: [] } } })),
        api.get('/deliveries/active').catch(() => ({ data: { data: { deliveries: [] } } })),
        api.get('/driver-routes').catch(() => ({ data: { data: { routes: [] } } })),
      ]);
      setOffers(offersRes.data.data.offers || []);
      setActiveDeliveries(activeRes.data.data.deliveries || []);
      setRoutes(routesRes.data.data.routes || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const handleToggleAvailability = async () => {
    if (!driver) return;
    setError('');
    try {
      const nextVal = !(driver.is_available ?? true);
      await api.patch('/drivers/me/availability', { isAvailable: nextVal });
      await refreshProfile();
      setNotice(nextVal ? 'You are now Online and receiving route offers.' : 'You are now Offline.');
    } catch {
      setError('Could not update availability');
    }
  };

  const handlePublishRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await api.post('/driver-routes', {
        originAddress,
        originCoordinates: [78.995, 21.105],
        destinationAddress,
        destinationCoordinates: [79.002, 20.93],
        departureTime: new Date(Date.now() + 15 * 60000).toISOString(),
        estimatedArrivalTime: new Date(Date.now() + 120 * 60000).toISOString(),
        maxDetourKm: Number(maxDetourKm),
        availableWeightKg: Number(availableWeightKg),
        availableVolumeCm3: 500000,
      });
      setNotice('Route published! Matching compatible deliveries...');
      setActiveNav('opportunities');
      fetchAll();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      setError(msg || 'Failed to publish route');
    }
  };

  const handleAccept = async (offerItem: DeliveryOfferItem) => {
    setError('');
    try {
      await api.post(`/deliveries/${offerItem.deliveryId}/accept`, {
        driverRouteId: offerItem.offer.driverRouteId,
      });
      setNotice('Delivery assigned! Proceed to supplier pickup.');
      setActiveNav('active');
      fetchAll();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      setError(msg || 'Could not accept delivery');
    }
  };

  const handleRejectOffer = async (deliveryId: string) => {
    setError('');
    try {
      await api.post(`/deliveries/${deliveryId}/reject`);
      setNotice('Offer declined.');
      fetchAll();
    } catch {
      setError('Could not decline offer');
    }
  };

  const handleCancelAssignment = async (deliveryId: string) => {
    setError('');
    try {
      await api.post(`/deliveries/${deliveryId}/cancel-assignment`);
      setNotice('Assignment cancelled; delivery returned to matching pool.');
      fetchAll();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      setError(msg || 'Could not cancel assignment');
    }
  };

  const handleOtp = async (deliveryId: string, action: 'confirm-pickup' | 'confirm-delivery') => {
    if (verifyingId === deliveryId) return;
    setError('');
    setNotice('');
    setVerifyingId(deliveryId);
    try {
      const normalized = (otpInputs[deliveryId] || '').replace(/[\s-]+/g, '').trim();
      await api.post(`/deliveries/${deliveryId}/${action}`, { otp: normalized });
      setNotice(action === 'confirm-pickup' ? 'Pickup verified! Now in transit to factory.' : 'Delivery verified & earnings credited!');
      setOtpInputs((prev) => ({ ...prev, [deliveryId]: '' }));
      await refreshProfile();
      await fetchAll();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      setError(msg || 'OTP verification failed');
    } finally {
      setVerifyingId(null);
    }
  };

  const isAvailable = driver?.is_available ?? true;

  return (
    <DashboardLayout navItems={NAV_ITEMS} activeNav={activeNav} onSelectNav={setActiveNav}>
      <PageHeading
        eyebrow="DELIVERY PARTNER PORTAL"
        title="Route-Matched Logistics & Earnings"
        subtitle="Publish your planned journey and earn incremental income on compatible industrial deliveries."
        action={
          driver && (
            <Button
              size="sm"
              variant={isAvailable ? 'primary' : 'secondary'}
              onClick={handleToggleAvailability}
            >
              <span className={`w-2 h-2 rounded-full ${isAvailable ? 'bg-emerald-400' : 'bg-slate-400'}`} />
              {isAvailable ? 'Available for Offers' : 'Offline (Paused)'}
            </Button>
          )
        }
      />

      {error && <div className="mb-4"><ErrorState message={error} onRetry={fetchAll} /></div>}
      {notice && <div className="mb-4 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium">{notice}</div>}
      {loading && <LoadingState />}

      {activeNav === 'overview' && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          <StatCard label="Vehicle" value={driver?.vehicle_type?.replace('_', ' ') || '—'} tone="blue" />
          <StatCard label="Completed Trips" value={driver?.completed_deliveries_count ?? 0} tone="white" />
          <StatCard label="Total Earnings" value={`₹${driver?.total_earnings ?? 0}`} tone="green" icon={<Wallet className="w-5 h-5" />} />
          <StatCard label="Rating" value={`${driver?.rating_avg ?? 5.0} ★`} tone="pink" />
        </div>
      )}

      {activeNav === 'routes' && (
        <div className="grid lg:grid-cols-3 gap-6">
          <ContentCard category="ROUTE AVAILABILITY" title="Publish Intended Travel Route" tone="blue">
            <form onSubmit={handlePublishRoute} className="space-y-4">
              <FormField label="Origin Location"><input required value={originAddress} onChange={(e) => setOriginAddress(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white" /></FormField>
              <FormField label="Destination"><input required value={destinationAddress} onChange={(e) => setDestinationAddress(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white" /></FormField>
              <div className="grid grid-cols-2 gap-3">
                <FormField label="Max Detour (km)"><input type="number" required value={maxDetourKm} onChange={(e) => setMaxDetourKm(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white" /></FormField>
                <FormField label="Capacity (kg)"><input type="number" required value={availableWeightKg} onChange={(e) => setAvailableWeightKg(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white" /></FormField>
              </div>
              <Button type="submit" className="w-full">Publish Route</Button>
            </form>
          </ContentCard>

          <div className="lg:col-span-2 space-y-4">
            {routes.length === 0 ? (
              <EmptyState title="No routes published yet" description="Publish your upcoming corridor journey on the left to match with deliveries." />
            ) : (
              routes.map((rt) => (
                <ContentCard key={rt.id} category="PUBLISHED CORRIDOR" title={`${rt.origin_address} → ${rt.destination_address}`} action={<StatusBadge status={rt.status} />}>
                  <div className="flex flex-wrap gap-4 text-xs text-slate-600">
                    <span>Max Detour: <strong>{rt.max_detour_km} km</strong></span>
                    <span>Remaining Capacity: <strong>{rt.available_weight_kg} kg</strong></span>
                    <span>Departs: {new Date(rt.departure_time).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                  </div>
                </ContentCard>
              ))
            )}
          </div>
        </div>
      )}

      {activeNav === 'opportunities' && (
        <div className="space-y-4">
          {offers.length === 0 ? (
            <EmptyState title="No delivery offers right now" description="Publish a travel route to receive compatible low-detour delivery offers." />
          ) : (
            offers.map((o) => (
              <ContentCard key={o.deliveryId} category="ROUTE MATCH" title={`${o.pickupZoneLabel} → ${o.dropoffZoneLabel}`}>
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="text-sm text-slate-600">
                    +{o.offer.detourKm} km detour • +{o.offer.additionalMinutes} min • {o.packageWeightKg} kg
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-lg font-bold text-emerald-700 mr-1">₹{o.offer.payoutAmount}</span>
                    <Button size="sm" variant="secondary" onClick={() => handleRejectOffer(o.deliveryId)}>Decline</Button>
                    <Button size="sm" onClick={() => handleAccept(o)}>Accept Delivery</Button>
                  </div>
                </div>
              </ContentCard>
            ))
          )}
        </div>
      )}

      {activeNav === 'active' && (
        <div className="space-y-4">
          {activeDeliveries.length === 0 ? (
            <EmptyState title="No active deliveries" description="Accepted delivery offers will appear here with OTP handoff controls." />
          ) : (
            activeDeliveries.map((d) => (
              <ContentCard key={d.id} category="ACTIVE TRIP" title={`${d.pickup_zone_label} → ${d.dropoff_zone_label}`}>
                <div className="space-y-4">
                  <DeliveryPipelineAnimation status={d.status} compact />
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-sm font-semibold text-emerald-700">Payout: ₹{d.driver_payout_amount}</span>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={d.status} />
                      <Button size="sm" variant="secondary" onClick={() => navigate(`/track/${d.id}`)}>
                        <MapPin className="w-3.5 h-3.5" /> Live View
                      </Button>
                    </div>
                  </div>
                  {(d.status === 'assigned' || d.status === 'en_route_to_pickup' || d.status === 'picked_up' || d.status === 'in_transit') && (
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        placeholder={d.status === 'picked_up' || d.status === 'in_transit' ? 'Enter 6-digit Delivery OTP' : 'Enter 6-digit Pickup OTP'}
                        value={otpInputs[d.id] || ''}
                        onChange={(e) => setOtpInputs({ ...otpInputs, [d.id]: e.target.value })}
                        className="px-3 py-1.5 rounded-xl border border-slate-300 text-sm font-mono w-full sm:w-56"
                      />
                      {d.status === 'picked_up' || d.status === 'in_transit' ? (
                        <Button size="sm" loading={verifyingId === d.id} onClick={() => handleOtp(d.id, 'confirm-delivery')}>Confirm Delivery</Button>
                      ) : (
                        <>
                          <Button size="sm" loading={verifyingId === d.id} onClick={() => handleOtp(d.id, 'confirm-pickup')}>Confirm Pickup</Button>
                          <Button size="sm" variant="danger" onClick={() => handleCancelAssignment(d.id)}>Cancel Trip</Button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </ContentCard>
            ))
          )}
        </div>
      )}
    </DashboardLayout>
  );
};
