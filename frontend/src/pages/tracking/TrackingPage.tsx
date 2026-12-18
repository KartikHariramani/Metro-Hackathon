import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { io, Socket } from 'socket.io-client';
import { ArrowLeft, Truck, MapPin, User, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import {
  Button,
  ContentCard,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeading,
  StatCard,
  StatusBadge,
} from '../../components/ui/DesignSystem';
import { api } from '../../services/api';
import { getAccessToken } from '../../services/api';
import { DeliveryTracking } from '../../types';
import { DeliveryPipelineAnimation } from '../../components/ui/DeliveryPipelineAnimation';

const STATUS_ORDER: string[] = [
  'matching',
  'offered',
  'assigned',
  'en_route_to_pickup',
  'picked_up',
  'in_transit',
  'delivered',
  'completed',
  'cancelled',
  'failed',
];

const STATUS_LABELS: Record<string, string> = {
  matching: 'Finding Driver',
  offered: 'Offer Sent',
  assigned: 'Driver Assigned',
  en_route_to_pickup: 'Driver Heading to Pickup',
  picked_up: 'Part Picked Up',
  in_transit: 'On the Way to You',
  delivered: 'Delivered',
  completed: 'Completed',
  cancelled: 'Cancelled',
  failed: 'Failed',
};

const STATUS_ICONS: Record<string, React.ReactNode> = {
  matching: <SearchIcon className="w-4 h-4" />,
  offered: <SendIcon className="w-4 h-4" />,
  assigned: <User className="w-4 h-4" />,
  en_route_to_pickup: <Truck className="w-4 h-4" />,
  picked_up: <CheckCircle2 className="w-4 h-4" />,
  in_transit: <Truck className="w-4 h-4" />,
  delivered: <CheckCircle2 className="w-4 h-4" />,
  completed: <CheckCircle2 className="w-4 h-4" />,
  cancelled: <AlertCircle className="w-4 h-4" />,
  failed: <AlertCircle className="w-4 h-4" />,
};

function SearchIcon({ className }: { className: string }) {
  return (
    <svg
      className={className}
      fill="none"
      stroke="currentColor"
      viewBox="0 0 24 24"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
    </svg>
  );
}
function SendIcon({ className }: { className: string }) {
  return (
    <svg
      className={className}
      fill="none"
      stroke="currentColor"
      viewBox="0 0 24 24"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2 0 0z" />
    </svg>
  );
}

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000';

export const TrackingPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const deliveryId = String(id ?? '');
  const [tracking, setTracking] = useState<DeliveryTracking | null>(null);
  const [liveLocation, setLiveLocation] = useState<{ lat: number; lng: number; recordedAt: string } | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const socketRef = useRef<Socket | null>(null);

  const fetchTracking = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/deliveries/${deliveryId}/tracking`);
      setTracking(res.data.data);
      if (res.data.data.location?.lat != null && res.data.data.location?.lng != null) {
        setLiveLocation({
          lat: res.data.data.location.lat,
          lng: res.data.data.location.lng,
          recordedAt: res.data.data.location.updated_at,
        });
      }
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message ||
        'Failed to load tracking';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!deliveryId) return;
    fetchTracking();

    const token = getAccessToken();
    if (!token) return;

    const socket = io(SOCKET_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      socket.emit('order:join', deliveryId);
      setNotice('Live tracking connected.');
    });

    socket.on('delivery:location_updated', (payload: DriverLocationUpdateRaw) => {
      if (payload.deliveryId !== deliveryId) return;
      setLiveLocation({
        lat: payload.lat,
        lng: payload.lng,
        recordedAt: payload.recordedAt,
      });
      setTracking((prev) => {
        if (!prev) return prev;
        const route = [...prev.route, { lat: payload.lat, lng: payload.lng, recorded_at: payload.recordedAt }]
          .slice(-50);
        return { ...prev, route, delivery: { ...prev.delivery, status: payload.status || prev.delivery.status } };
      });
      setNotice(`Driver location updated at ${new Date(payload.recordedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`);
    });

    socket.on('order:status_updated', (payload: { orderId: string; status: string }) => {
      if (payload.orderId !== deliveryId) return;
      setTracking((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          delivery: { ...prev.delivery, status: payload.status },
          order: prev.order ? { ...prev.order, status: payload.status } : null,
        };
      });
    });

    socket.on('disconnect', () => {
      setNotice('Live tracking disconnected. Refresh to reconnect.');
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [deliveryId]);

  const statusIndex = tracking ? STATUS_ORDER.indexOf(tracking.delivery.status) : -1;
  const completedStatuses = STATUS_ORDER.slice(0, Math.max(0, statusIndex + 1));
  const remainingStatuses = STATUS_ORDER.slice(Math.max(0, statusIndex + 1));

  const etaMinutes = tracking
    ? remainingStatuses.length * 15 + (tracking.location ? 0 : 10)
    : null;

  if (loading) return <LoadingState label="Loading live tracking..." />;
  if (error) return <ErrorState message={error} onRetry={fetchTracking} />;
  if (!tracking) return <EmptyState title="No tracking data" description="Unable to load delivery tracking." />;

  return (
    <DashboardLayout
      navItems={[
        { id: 'track', label: 'Live Tracking', icon: <MapPin className="w-4 h-4" /> },
      ]}
      activeNav="track"
      onSelectNav={() => {}}
    >
      <PageHeading
        eyebrow="LIVE DELIVERY TRACKING"
        title="Order on the Way"
        subtitle={`${tracking.delivery.pickup_zone_label} → ${tracking.delivery.dropoff_zone_label}`}
        action={
          <Button size="sm" variant="secondary" onClick={() => navigate(`/${user?.role || 'factory'}`)}>
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Dashboard
          </Button>
        }
      />

      {notice && (
        <div className="mb-4 p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-800 text-sm flex items-center gap-2">
          <MapPin className="w-4 h-4" /> {notice}
        </div>
      )}

      <div className="mb-6">
        <DeliveryPipelineAnimation
          status={tracking.delivery.status}
          partName={tracking.order?.item_snapshot?.title}
          etaLabel={etaMinutes != null ? `${etaMinutes} min ETA` : undefined}
          theme="light"
        />
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Status timeline */}
          <ContentCard category="DELIVERY STATUS" title="Tracking Timeline" tone="blue">
            <div className="relative space-y-4">
              <div className="absolute left-3 top-0 bottom-0 w-0.5 bg-slate-200" />
              {STATUS_ORDER.map((status, idx) => {
                const done = completedStatuses.includes(status);
                const current = status === tracking.delivery.status;
                const icon = STATUS_ICONS[status];
                return (
                  <div key={status} className="relative pl-10">
                    <div
                      className={`absolute left-1.5 top-2.5 w-3.5 h-3.5 rounded-full border-2 transition-colors duration-300 ${
                        current
                          ? 'bg-blue-600 border-blue-600 animate-pulse ring-4 ring-blue-100'
                          : done
                            ? 'bg-emerald-600 border-emerald-600'
                            : 'bg-white border-slate-300'
                      }`}
                    />
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center border-2 ${
                          done
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : current
                              ? 'bg-blue-600 border-blue-600 text-white animate-pulse'
                              : 'bg-white border-slate-300 text-slate-400'
                        }`}
                      >
                        {icon}
                      </div>
                      <div>
                        <div className={`text-sm font-semibold ${done || current ? 'text-slate-900' : 'text-slate-400'}`}>
                          {STATUS_LABELS[status]}
                        </div>
                        <div className="text-xs text-slate-400 uppercase tracking-wider">{status}</div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </ContentCard>

          {/* Live map location (card-based since no maps key configured) */}
          <ContentCard category="DRIVER LOCATION" title="Live Position" tone="blue">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Driver
                  </div>
                  <div className="font-bold text-slate-900">
                    {tracking.driver?.vehicle_registration_no || 'Driver assigned'}
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    {tracking.driver?.vehicle_type || ''} • {tracking.driver?.completed_deliveries_count || 0} deliveries
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">ETA</div>
                  <div className="text-2xl font-bold text-slate-900">
                    {etaMinutes != null ? `${etaMinutes} min` : '—'}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">Latitude</div>
                  <div className="font-mono text-base sm:text-lg font-bold text-slate-900 break-all">
                    {liveLocation?.lat?.toFixed(6) ?? tracking.location?.lat?.toFixed(6) ?? '—'}
                  </div>
                </div>
                <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">Longitude</div>
                  <div className="font-mono text-base sm:text-lg font-bold text-slate-900 break-all">
                    {liveLocation?.lng?.toFixed(6) ?? tracking.location?.lng?.toFixed(6) ?? '—'}
                  </div>
                </div>
              </div>

              {liveLocation && (
                <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-sm">
                  <div className="flex items-center gap-2 mb-1">
                    <MapPin className="w-4 h-4 text-blue-600" />
                    <span className="font-semibold text-slate-800">Live position received</span>
                  </div>
                  <div className="text-xs text-slate-500">
                    at{' '}
                    {new Date(liveLocation.recordedAt).toLocaleString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                </div>
              )}

              <div className="border-t border-slate-200 pt-4">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-3">
                  Route History (last pings)
                </div>
                <div className="space-y-2">
                  {(tracking.route || []).slice().reverse().slice(0, 8).map((pt, i) => (
                    <div key={i} className="flex items-center justify-between text-sm p-2 rounded-lg border border-slate-100 bg-white/50">
                      <span className="font-mono text-xs text-slate-500">
                        {pt.lat.toFixed(5)}, {pt.lng.toFixed(5)}
                      </span>
                      <span className="text-xs text-slate-400">
                        {new Date(pt.recorded_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </ContentCard>
        </div>

        <div className="lg:col-span-1 space-y-6">
          <ContentCard category="ORDER SUMMARY" title="Your Part" tone="white">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm text-slate-600">Part</span>
                <span className="font-mono font-bold text-slate-900">
                  {tracking.order?.item_snapshot?.title || '—'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-slate-600">MPN</span>
                <span className="font-mono text-xs text-slate-500">
                  {tracking.order?.item_snapshot?.partNumber || '—'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-slate-600">Qty</span>
                <span className="text-sm font-semibold text-slate-900">
                  {tracking.order?.item_snapshot?.quantity || 1}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-slate-600">Urgency</span>
                <StatusBadge status={tracking.order?.urgency || 'normal'} />
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <span className="text-sm text-slate-600">Required by</span>
                <span className="text-sm font-semibold text-slate-900">
                  {tracking.order?.required_by ? new Date(tracking.order.required_by).toLocaleString() : '—'}
                </span>
              </div>
            </div>
          </ContentCard>

          <ContentCard category="ACTIONS" title="Chain of Custody" tone="blue">
            <p className="text-xs text-slate-600 mb-3">
              Keep your 6-digit OTP ready for verified supplier pickup and factory gate handoff.
            </p>
            <Button variant="secondary" className="w-full" onClick={() => navigate(`/${user?.role || 'factory'}`)}>
              View Orders &amp; OTPs
            </Button>
          </ContentCard>
        </div>
      </div>
    </DashboardLayout>
  );
};

interface DriverLocationUpdateRaw {
  deliveryId: string;
  orderId: string;
  driverId: string;
  lat: number;
  lng: number;
  recordedAt: string;
  status: string;
}

export default TrackingPage;
