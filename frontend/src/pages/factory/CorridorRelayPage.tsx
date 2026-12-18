import React, { useCallback, useEffect, useState } from 'react';
import { Truck, Bus, MapPin, Phone, CheckCircle2, X, Loader2, Mail, Wallet } from 'lucide-react';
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

export const CorridorRelayPage: React.FC = () => {
  const [deliveries, setDeliveries] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Tier selection
  const [selectDeliveryId, setSelectDeliveryId] = useState('');
  const [tier, setTier] = useState<'tier1_midc' | 'tier2_corridor'>('tier1_midc');
  const [runnerType, setRunnerType] = useState<'security_peon' | 'midc_runner' | 'own_bike'>('own_bike');
  const [runnerName, setRunnerName] = useState('');

  // OTP verify
  const [verifyLegId, setVerifyLegId] = useState('');
  const [otp, setOtp] = useState('');

  const fetchDeliveries = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/deliveries/active');
      const data = res.data.data || [];
      // Filter to deliveries that need tier selection or are corridor
      setDeliveries(data);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message ||
        'Failed to load deliveries';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDeliveries();
  }, [fetchDeliveries]);

  const handleSelectTier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectDeliveryId) {
      setError('Select a delivery first.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await api.post('/corridor/select-tier', {
        deliveryId: selectDeliveryId,
        tier,
        tier1RunnerType: tier === 'tier1_midc' ? runnerType : undefined,
        tier1RunnerName: tier === 'tier1_midc' ? runnerName || null : undefined,
      });
      setNotice(
        `Tier ${tier === 'tier1_midc' ? '1 (MIDC bike, <5 km)' : '2 (Corridor Relay Express ~45–60 min)'} set.`
      );
      fetchDeliveries();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message ||
        'Tier selection failed';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await api.post(`/corridor/relay-legs/${verifyLegId}/verify-otp`, { otp });
      setNotice('Handoff OTP verified. Leg advanced.');
      setOtp('');
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message ||
        'OTP verification failed';
      setError(msg);
    }
  };

  const tier1Count = deliveries.filter((d) => d.delivery_tier === 'tier1_midc').length;
  const tier2Count = deliveries.filter((d) => d.delivery_tier === 'tier2_corridor').length;

  return (
    <DashboardLayout
      navItems={[
        { id: 'corridor', label: 'Corridor Relay', icon: <Bus className="w-4 h-4" /> },
      ]}
      activeNav="corridor"
      onSelectNav={() => {}}
    >
      <PageHeading
        eyebrow="CORRIDOR RELAY EXPRESS — CHHATRAPATI → BUTIBORI"
        title="Tier 1 & Tier 2 Logistics"
        subtitle="Tier 1: factory-to-factory bike (<5 km MIDC). Tier 2: Chhatrapati Square hub → verified commuter bus → Butibori last-mile dash (~45–60 min)."
      />

      {error && <ErrorState message={error} onRetry={fetchDeliveries} />}
      {notice && (
        <div className="mb-4 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" /> {notice}
        </div>
      )}

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Tier selection */}
          <ContentCard category="STEP 1" title="Select Delivery Tier" tone="blue">
            <form onSubmit={handleSelectTier} className="space-y-4">
              <FormField label="Active Delivery">
                <Dropdown
                  value={selectDeliveryId}
                  onChange={(e) => setSelectDeliveryId(e.target.value)}
                  className="w-full"
                >
                  <option value="">Select a delivery</option>
                  {deliveries.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.pickup_zone_label} → {d.dropoff_zone_label} ({d.status})
                    </option>
                  ))}
                </Dropdown>
              </FormField>
              <FormField label="Tier">
                <Dropdown value={tier} onChange={(e) => setTier(e.target.value as any)} className="w-full">
                  <option value="tier1_midc">
                    Tier 1 — MIDC factory-to-factory bike (&lt;5 km)
                  </option>
                  <option value="tier2_corridor">
                    Tier 2 — Corridor Relay Express (Chhatrapati Square → Butibori bus ~45–60 min)
                  </option>
                </Dropdown>
              </FormField>
              {tier === 'tier1_midc' && (
                <>
                  <FormField label="Runner Type">
                    <Dropdown value={runnerType} onChange={(e) => setRunnerType(e.target.value as any)} className="w-full">
                      <option value="own_bike">Buyer's own bike / security peon</option>
                      <option value="midc_runner">Local MIDC runner (15–20 min)</option>
                      <option value="security_peon">Factory security / peon on bike</option>
                    </Dropdown>
                  </FormField>
                  <FormField label="Runner Name (optional)">
                    <input
                      value={runnerName}
                      onChange={(e) => setRunnerName(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                    />
                  </FormField>
                </>
              )}
              {tier === 'tier2_corridor' && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-sm">
                  <div className="flex items-center gap-2 mb-1">
                    <Mail className="w-4 h-4 text-amber-600" />
                    <span className="font-semibold text-amber-800">Hub handling fee: ₹20/parcel</span>
                  </div>
                  <div className="text-xs text-amber-700">
                    City dealer drops sealed pouch at Chhatrapati Square hub → verified commuter carries on 10-min bus →
                    Butibori stop partner → local biker last-mile dash to factory gate.
                  </div>
                </div>
              )}
              <Button type="submit" variant="primary" loading={loading} className="w-full">
                Set Delivery Tier
              </Button>
            </form>
          </ContentCard>

          {/* Relay legs */}
          <ContentCard category="RELAY LEGS" title="Handoff Tracking" tone="blue">
            {deliveries.length === 0 ? (
              <EmptyState title="No active deliveries" description="Create an order first, then assign a delivery tier here." />
            ) : (
              <div className="space-y-3">
                {deliveries.map((d) => {
                  if (!d.delivery_tier) return null;
                  return (
                    <div key={d.id} className="p-4 rounded-xl border border-slate-200 bg-white">
                      <div className="flex items-center justify-between mb-2">
                        <div>
                          <div className="font-semibold text-slate-900">
                            {d.pickup_zone_label} → {d.dropoff_zone_label}
                          </div>
                          <div className="text-xs text-slate-500">
                            {d.delivery_tier === 'tier1_midc'
                              ? 'Tier 1 — MIDC bike'
                              : 'Tier 2 — Corridor Relay'}
                            {d.tier1_runner_type ? ` • ${d.tier1_runner_type.replace('_', ' ')}` : ''}
                          </div>
                        </div>
                        <StatusBadge status={d.status} />
                      </div>
                      {d.delivery_tier === 'tier2_corridor' && (
                        <div className="mt-3 p-3 rounded-lg border border-slate-100 bg-slate-50">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                            Corridor legs
                          </div>
                          <div className="flex items-center gap-2 text-xs text-slate-600">
                            <span className="flex items-center gap-1">
                              <MapPin className="w-3 h-3" /> Chhatrapati Square Hub
                            </span>
                            <span className="text-slate-400">→</span>
                            <span className="flex items-center gap-1">
                              <Bus className="w-3 h-3" /> Commuter Bus
                            </span>
                            <span className="text-slate-400">→</span>
                            <span className="flex items-center gap-1">
                              <MapPin className="w-3 h-3" /> Butibori Last-Mile
                            </span>
                          </div>
                          <div className="mt-2 flex gap-2">
                            <Button size="sm" onClick={() => setVerifyLegId(d.id)}>
                              Verify Handoff OTP
                            </Button>
                          </div>
                        </div>
                      )}
                      {d.delivery_tier === 'tier1_midc' && (
                        <div className="mt-3 p-3 rounded-lg border border-blue-100 bg-blue-50">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-blue-600 mb-2">
                            Tier 1 Runner
                          </div>
                          <div className="text-xs text-slate-600">
                            {d.tier1_runner_name || 'Runner assigned'} • {d.tier1_runner_type || 'own_bike'}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </ContentCard>

          {/* OTP verification */}
          {verifyLegId && (
            <ContentCard category="OTP VERIFY" title="Verify Handoff OTP" tone="pink">
              <form onSubmit={handleVerifyOtp} className="space-y-3">
                <FormField label="6-digit Handoff OTP">
                  <input
                    required
                    maxLength={6}
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono bg-white text-center tracking-widest"
                  />
                </FormField>
                <div className="flex gap-2">
                  <Button type="submit" variant="primary" className="flex-1">Verify</Button>
                  <Button type="button" variant="secondary" onClick={() => setVerifyLegId('')}>
                    Cancel
                  </Button>
                </div>
              </form>
            </ContentCard>
          )}
        </div>

        <div className="lg:col-span-1 space-y-6">
          <ContentCard category="TIERS" title="Tier Summary" tone="white">
            <div className="space-y-3">
              <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
                <div className="text-[10px] font-bold uppercase tracking-wider text-blue-600 mb-1">Tier 1</div>
                <div className="text-2xl font-bold text-slate-900">{tier1Count}</div>
                <div className="text-xs text-slate-500 mt-1">MIDC bike (&lt;5 km)</div>
              </div>
              <div className="p-3 rounded-xl border border-slate-200 bg-amber-50">
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-600 mb-1">Tier 2</div>
                <div className="text-2xl font-bold text-amber-900">{tier2Count}</div>
                <div className="text-xs text-slate-500 mt-1">Corridor Express bus</div>
              </div>
            </div>
          </ContentCard>

          <ContentCard category="COMMUTER" title="Be a Commuter Courier" tone="blue">
            <p className="text-xs text-slate-600 mb-3">
              Already ride the Chhatrapati → Butibori bus? Carry sealed spare-part pouches and earn ₹40–₹60 per trip.
            </p>
            <Button variant="secondary" className="w-full text-sm disabled:opacity-50 disabled:cursor-not-allowed">
              Register as Courier (OTP via phone)
            </Button>
            <div className="mt-3 p-2 rounded-lg border border-slate-100 bg-slate-50 text-xs text-slate-500">
              Earnings credited to UPI after each verified leg. Platform takes no cut from courier earnings.
            </div>
          </ContentCard>
        </div>
      </div>
    </DashboardLayout>
  );
};

export default CorridorRelayPage;
