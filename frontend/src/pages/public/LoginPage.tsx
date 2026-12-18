import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Wrench } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { api } from '../../services/api';
import { Button, ErrorState, FormField } from '../../components/ui/DesignSystem';

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [forgotMode, setForgotMode] = useState(false);
  const [loading, setLoading] = useState(false);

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
            {forgotMode ? 'Send Recovery Link' : 'Sign In'}
          </Button>
        </form>

        <div className="text-center text-xs text-slate-500">
          New to UdyogMitra?{' '}
          <Link to="/register" className="font-bold text-blue-700 hover:underline">Create an account</Link>
        </div>
      </div>
    </div>
  );
};
