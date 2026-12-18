import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Wrench } from 'lucide-react';
import { api, setAccessToken } from '../../services/api';
import { isSupabaseClientConfigured, supabase } from '../../services/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { Button, ErrorState, FormField } from '../../components/ui/DesignSystem';

export const RegisterPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const initialRole = (searchParams.get('role') as 'factory' | 'supplier' | 'driver') || 'factory';
  const navigate = useNavigate();
  const { refreshProfile } = useAuth();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'factory' | 'supplier' | 'driver'>(initialRole);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const pwChecks = [
    password.length >= 8,
    /[A-Z]/.test(password),
    /[a-z]/.test(password),
    /[0-9]/.test(password),
  ];
  const pwScore = pwChecks.filter(Boolean).length;
  const pwLabel = pwScore <= 1 ? 'Weak' : pwScore <= 3 ? 'Fair' : 'Strong';
  const pwColor = pwScore <= 1 ? 'bg-red-500' : pwScore <= 3 ? 'bg-amber-500' : 'bg-emerald-500';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.post('/auth/register', { fullName, email, phone, password, role });
      if (res.data.data.accessToken) {
        setAccessToken(res.data.data.accessToken);
        if (isSupabaseClientConfigured() && res.data.data.refreshToken) {
          await supabase.auth.setSession({
            access_token: res.data.data.accessToken,
            refresh_token: res.data.data.refreshToken,
          });
        }
        await refreshProfile();
        navigate('/onboarding');
      } else {
        navigate('/login');
      }
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      setError(msg || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl border border-slate-200 shadow-xl shadow-slate-900/5 p-6 sm:p-8 space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-slate-900 flex items-center justify-center">
            <Wrench className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Join UdyogMitra</h1>
            <p className="text-xs text-slate-500">Select your stakeholder role</p>
          </div>
        </div>

        {error && <ErrorState message={error} />}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-3 gap-2">
            {(['factory', 'supplier', 'driver'] as const).map((r) => (
              <button
                type="button"
                key={r}
                onClick={() => setRole(r)}
                className={`py-2 px-3 rounded-full text-xs font-bold capitalize border cursor-pointer ${
                  role === r ? 'bg-blue-700 text-white border-blue-700' : 'bg-white text-slate-700 border-slate-300'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
          <FormField label="Full Name">
            <input required value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full px-4 py-2 rounded-xl border border-slate-300 text-sm" />
          </FormField>
          <FormField label="Work Email">
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-4 py-2 rounded-xl border border-slate-300 text-sm" />
          </FormField>
          <FormField label="Mobile (+91...)">
            <input required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+919823011223" className="w-full px-4 py-2 rounded-xl border border-slate-300 text-sm" />
          </FormField>
          <FormField label="Password (min 8 chars, upper, lower, digit)">
            <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="w-full px-4 py-2 rounded-xl border border-slate-300 text-sm" />
            {password.length > 0 && (
              <div className="mt-2 space-y-1">
                <div className="grid grid-cols-4 gap-1.5">
                  {[0, 1, 2, 3].map((idx) => (
                    <div
                      key={idx}
                      className={`h-1.5 rounded-full transition-colors ${idx < pwScore ? pwColor : 'bg-slate-200'}`}
                    />
                  ))}
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>Strength: <strong className="text-slate-700">{pwLabel}</strong></span>
                  <span>8+ chars • A-Z • a-z • 0-9</span>
                </div>
              </div>
            )}
          </FormField>
          <Button type="submit" loading={loading} className="w-full">Register &amp; Continue</Button>
        </form>

        <div className="text-center text-xs text-slate-500">
          Already registered? <Link to="/login" className="font-bold text-blue-700 hover:underline">Sign in</Link>
        </div>
      </div>
    </div>
  );
};
