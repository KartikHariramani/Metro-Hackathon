import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { api } from '../../services/api';
import { Button, ContentCard, ErrorState, FormField, PageHeading } from '../../components/ui/DesignSystem';

export const OnboardingPage: React.FC = () => {
  const { user, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const [name, setName] = useState('');
  const [gstNumber, setGstNumber] = useState('');
  const [addressLine1, setAddressLine1] = useState('');
  const [city, setCity] = useState('Nagpur');
  const [industrialZone, setIndustrialZone] = useState('');
  const [state, setState] = useState('Maharashtra');
  const [postalCode, setPostalCode] = useState('440016');
  const [lat, setLat] = useState('21.0598');
  const [lng, setLng] = useState('79.0432');

  const [vehicleType, setVehicleType] = useState('pickup_van');
  const [vehicleRegistrationNo, setVehicleRegistrationNo] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [licenseExpiry, setLicenseExpiry] = useState('2030-12-31');
  const [maxWeightKg, setMaxWeightKg] = useState('500');

  const handleOrgSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await api.post('/organisations', {
        name,
        type: user?.role === 'supplier' ? 'supplier' : 'factory',
        gstNumber: gstNumber || null,
        contactEmail: user?.email,
        contactPhone: user?.phone,
        addressLine1,
        city,
        industrialZone,
        state,
        postalCode,
        lat: Number(lat),
        lng: Number(lng),
      });
      await refreshProfile();
      navigate(`/${user?.role}`);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      setError(msg || 'Onboarding failed');
    } finally {
      setLoading(false);
    }
  };

  const handleDriverSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await api.post('/drivers/profile', {
        vehicleType,
        vehicleRegistrationNo,
        licenseNumber,
        licenseExpiry,
        maxWeightKg: Number(maxWeightKg),
        maxVolumeCm3: 1000000,
      });
      await refreshProfile();
      navigate('/driver');
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      setError(msg || 'Driver onboarding failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 py-12 px-4">
      <div className="max-w-2xl mx-auto">
        <PageHeading
          eyebrow="ACCOUNT SETUP"
          title="Complete Your Onboarding"
          subtitle={`Submit your ${user?.role} details for verification`}
        />
        <ContentCard>
          {error && <div className="mb-4"><ErrorState message={error} /></div>}
          {user?.role === 'driver' ? (
            <form onSubmit={handleDriverSubmit} className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <FormField label="Vehicle Type">
                  <select value={vehicleType} onChange={(e) => setVehicleType(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm">
                    <option value="two_wheeler">Two Wheeler</option>
                    <option value="three_wheeler">Three Wheeler</option>
                    <option value="hatchback">Hatchback</option>
                    <option value="pickup_van">Pickup Van</option>
                    <option value="mini_truck">Mini Truck</option>
                  </select>
                </FormField>
                <FormField label="Registration No">
                  <input required value={vehicleRegistrationNo} onChange={(e) => setVehicleRegistrationNo(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
                </FormField>
                <FormField label="Driving License No">
                  <input required value={licenseNumber} onChange={(e) => setLicenseNumber(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
                </FormField>
                <FormField label="License Expiry">
                  <input type="date" required value={licenseExpiry} onChange={(e) => setLicenseExpiry(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
                </FormField>
                <FormField label="Max Capacity (kg)">
                  <input type="number" required value={maxWeightKg} onChange={(e) => setMaxWeightKg(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
                </FormField>
              </div>
              <Button type="submit" loading={loading}>Submit Driver Profile</Button>
            </form>
          ) : (
            <form onSubmit={handleOrgSubmit} className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <FormField label="Organisation Name">
                  <input required value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
                </FormField>
                <FormField label="GSTIN (Optional)">
                  <input value={gstNumber} onChange={(e) => setGstNumber(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
                </FormField>
                <div className="sm:col-span-2">
                  <FormField label="Plot / Street Address">
                    <input required value={addressLine1} onChange={(e) => setAddressLine1(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
                  </FormField>
                </div>
                <FormField label="Industrial Zone">
                  <input value={industrialZone} onChange={(e) => setIndustrialZone(e.target.value)} placeholder="MIHAN / Hingna MIDC" className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
                </FormField>
                <FormField label="City">
                  <input required value={city} onChange={(e) => setCity(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
                </FormField>
                <FormField label="State">
                  <input required value={state} onChange={(e) => setState(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
                </FormField>
                <FormField label="Postal Code">
                  <input required value={postalCode} onChange={(e) => setPostalCode(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
                </FormField>
                <FormField label="Latitude">
                  <input required value={lat} onChange={(e) => setLat(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono" />
                </FormField>
                <FormField label="Longitude">
                  <input required value={lng} onChange={(e) => setLng(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono" />
                </FormField>
              </div>
              <Button type="submit" loading={loading}>Submit Organisation</Button>
            </form>
          )}
        </ContentCard>
      </div>
    </div>
  );
};
