import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Wrench } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { api } from '../../services/api';
import { UserRole } from '../../types';
import { Button, ErrorState, FormField } from '../../components/ui/DesignSystem';

const PORTAL_ROLES: { id: UserRole; label: string }[] = [
  { id: 'factory', label: 'Factory' },
  { id: 'supplier', label: 'Supplier' },
  { id: 'driver', label: 'Driver' },
  { id: 'admin', label: 'Admin' },
];

const ROLE_LABELS: Record<UserRole, string> = {
  factory: 'Factory',
  supplier: 'Supplier',
  driver: 'Driver',
  admin: 'Admin',
};

export const LoginPage: React.FC = () => {
  const { login, logout } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawRole = searchParams.get('role') as UserRole | null;
  const initialRole: UserRole =
    rawRole && ['factory', 'supplier', 'driver', 'admin'].includes(rawRole) ? rawRole : 'factory';

  const [selectedRole, setSelectedRole] = useState<UserRole>(initialRole);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [forgotMode, setForgotMode] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSelectRole = (role: UserRole) => {
    setSelectedRole(role);
    setError('');
    setSearchParams({ role }, { replace: true });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    try {
      if (forgotMode) {
        await api.post('/auth/forgot-password', { email });
        setNotice('Recovery link dispatched if an account exists for this email.');
        setForgotMode(false);
      } else {
        const profile = await login(email, password);
        if (profile.role !== selectedRole) {
          await logout();
          setError(
            `This account is registered as ${ROLE_LABELS[profile.role]}, not ${ROLE_LABELS[selectedRole]}. Please select the ${ROLE_LABELS[profile.role]} tab or sign in with a ${ROLE_LABELS[selectedRole]} account.`
          );
          return;
        }
        navigate(`/${profile.role}`);
      }
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      setError(msg || (forgotMode ? 'Unable to send recovery email' : 'Invalid email or password'));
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
            <h1 className="text-xl font-bold text-slate-900">
              {forgotMode ? 'Reset your password' : 'Sign in to UdyogMitra'}
            </h1>
            <p className="text-xs text-slate-500">उद्योगमित्र • Industrial Supply Network</p>
          </div>
        </div>

        {error && <ErrorState message={error} />}
        {notice && (
          <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
            {notice}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {!forgotMode && (
            <div>
              <div className="text-xs font-semibold text-slate-600 mb-2">Select Portal</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {PORTAL_ROLES.map((r) => (
                  <button
                    type="button"
                    key={r.id}
                    onClick={() => handleSelectRole(r.id)}
                    className={`py-2 px-3 rounded-full text-xs font-bold border cursor-pointer transition-colors ${
                      selectedRole === r.id
                        ? 'bg-blue-700 text-white border-blue-700'
                        : 'bg-white text-slate-700 border-slate-300 hover:border-blue-400'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>
          )}
          <FormField label="Work Email">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </FormField>
          {!forgotMode && (
            <FormField label="Password">
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </FormField>
          )}
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                setForgotMode((m) => !m);
                setError('');
              }}
              className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
            >
              {forgotMode ? 'Back to Sign In' : 'Forgot password?'}
            </button>
          </div>
          <Button type="submit" loading={loading} className="w-full">
            {forgotMode ? 'Send Recovery Link' : `Sign In to ${ROLE_LABELS[selectedRole]} Portal`}
          </Button>
        </form>

        <div className="text-center text-xs text-slate-500">
          New to UdyogMitra?{' '}
          <Link
            to={selectedRole === 'admin' ? '/register' : `/register?role=${selectedRole}`}
            className="font-bold text-blue-700 hover:underline"
          >
            Create an account
          </Link>
        </div>
      </div>
    </div>
  );
};
