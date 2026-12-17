import React, { useCallback, useEffect, useState } from 'react';
import { Phone, CreditCard, Share2, Copy, AlertTriangle, DollarSign } from 'lucide-react';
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
import { api } from '../../services/api';

export const ReferralPage: React.FC = () => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [applyOpen, setApplyOpen] = useState(false);
  const [referralCode, setReferralCode] = useState('');

  const fetch = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/referrals/my');
      setData(res.data.data);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message ||
        'Failed to load referral data';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetch();
  }, [fetch]);

  const handleGenerate = async () => {
    setError('');
    try {
      await api.post('/referrals/generate-code', {});
      setNotice('Referral code generated.');
      fetch();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message ||
        'Generate failed';
      setError(msg);
    }
  };

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/referrals/apply-code', { referralCode });
      setNotice('Referral code applied. Credit unlocks on your first paid emergency order.');
      setApplyOpen(false);
      setReferralCode('');
      fetch();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message ||
        'Apply failed';
      setError(msg);
    }
  };

  const copyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setNotice('Referral code copied.');
  };

  if (loading) return <LoadingState label="Loading referral data..." />;

  const myReferrals = data?.referrals || [];
  const credits = data?.credits || [];
  const commissions = data?.commissions || [];
  const totalCredit = data?.totalCreditEarned || 0;
  const totalCommission = data?.totalCommission || 0;
  const myCode = myReferrals.length > 0 ? myReferrals[0].referral_code : null;

  return (
    <DashboardLayout
      navItems={[
        { id: 'referrals', label: 'Refer & Earn', icon: <Share2 className="w-4 h-4" /> },
      ]}
      activeNav="referrals"
      onSelectNav={() => {}}
    >
      <PageHeading
        eyebrow="REFER & EARN — FUNDED BY TRANSACTIONS, NOT CASH"
        title="Refer & Earn"
        subtitle="Earn priority credits and commissions only when a referred factory completes a paid emergency order. No cash signup bounties."
      />

      {error && <ErrorState message={error} onRetry={fetch} />}
      {notice && (
        <div className="mb-4 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium flex items-center gap-2">
          <DollarSign className="w-4 h-4" /> {notice}
        </div>
      )}

      <div className="grid lg:grid-cols-4 gap-6 mb-6">
        <StatCard label="Priority Credits Earned" value={totalCredit} tone="blue" icon={<CreditCard className="w-5 h-5" />} />
        <StatCard label="Commission Earned" value={totalCommission} tone="blue" icon={<DollarSign className="w-5 h-5" />} />
        <StatCard label="Referrals" value={myReferrals.length} tone="pink" icon={<Share2 className="w-5 h-5" />} />
        <StatCard label="Completed" value={myReferrals.filter((r: any) => r.status === 'completed').length} tone="green" icon={<Phone className="w-5 h-5" />} />
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* My referral code */}
          <ContentCard category="YOUR CODE" title="Share Your Referral Code" tone="blue">
            <div className="space-y-4">
              {myCode ? (
                <>
                  <div className="flex items-center gap-3">
                    <div className="flex-1 p-4 rounded-xl border border-slate-200 bg-slate-50 font-mono font-bold text-slate-900 text-center">
                      {myCode}
                    </div>
                    <Button size="sm" onClick={() => copyCode(myCode)} variant="secondary">
                      <>
                        <Copy className="w-4 h-4" /> Copy
                      </>
                    </Button>
                    <Button size="sm" variant="primary" onClick={handleGenerate}>
                      <>
                        <Share2 className="w-4 h-4" /> Share
                      </>
                    </Button>
                  </div>
                  <p className="text-xs text-slate-500">
                    Send this code to a neighbouring factory, dealer, or repair shop. When they complete their first paid
                    emergency order, you get ₹100 priority credit.
                  </p>
                </>
              ) : (
                <div className="text-center py-6">
                  <AlertTriangle className="w-8 h-8 text-slate-400 mx-auto mb-3" />
                  <p className="text-sm text-slate-600 mb-3">No referral code yet.</p>
                  <Button onClick={handleGenerate} variant="primary" className="w-full">
                    Generate My Referral Code
                  </Button>
                </div>
              )}
            </div>
          </ContentCard>

          {/* Apply code */}
          <ContentCard category="APPLY CODE" title="Enter a Referral Code" tone="pink">
            <form onSubmit={handleApply} className="space-y-3">
              <FormField label="Referral Code">
                <input
                  required
                  value={referralCode}
                  onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                  placeholder="e.g. UM4A2F9"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono text-center tracking-widest uppercase bg-white"
                />
              </FormField>
              <p className="text-xs text-slate-500">
                Applied code earns you credit on your first paid emergency order (₹250–₹400 restart fee + Corridor Express).
              </p>
              <Button type="submit" variant="primary" className="w-full">Apply Code</Button>
            </form>
          </ContentCard>

          {/* Referrals list */}
          <ContentCard category="REFERRALS" title="Your Referrals" tone="white">
            {myReferrals.length === 0 ? (
              <EmptyState title="No referrals yet" description="Share your code to start earning." />
            ) : (
              <div className="space-y-3">
                {myReferrals.map((r: any) => (
                  <div key={r.id} className="p-3 rounded-xl border border-slate-200 bg-white">
                    <div className="flex items-center justify-between mb-1">
                      <div className="font-mono text-xs font-bold text-slate-900">{r.referral_code}</div>
                      <StatusBadge status={r.status} />
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <div>
                        <div className="text-slate-600">Referred org</div>
                        <div className="text-slate-900">{r.referred_org_id || 'Pending signup'}</div>
                      </div>
                      <div className="text-right">
                        <div className="font-bold text-slate-900">₹{Number(r.credit_earned || 0)}</div>
                        <div className="text-[10px] text-slate-500 uppercase">credit</div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </ContentCard>
        </div>

        <div className="lg:col-span-1 space-y-6">
          {/* Credits */}
          <ContentCard category="CREDITS" title="Priority Credits" tone="blue">
            {credits.length === 0 ? (
              <EmptyState title="No credits" description="Earn credits when a referred factory completes a paid order." />
            ) : (
              <div className="space-y-3">
                {credits.map((c: any) => (
                  <div key={c.id} className="p-3 rounded-xl border border-slate-200 bg-white">
                    <div className="flex items-center justify-between mb-1">
                      <div className="text-xs font-bold uppercase tracking-wider text-slate-500">{c.credit_type}</div>
                      <div className="text-xs font-bold text-slate-900">₹{c.balance}</div>
                    </div>
                    <div className="text-xs text-slate-500">
                      Earned {c.total_earned} • Used {c.total_used}
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div className="mt-3 p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-800">
              Credits unlock: 2 free express deliveries or Top-Priority SOS Broadcast. Zero cash payout — redeemable on
              platform only.
            </div>
          </ContentCard>

          {/* Commissions */}
          <ContentCard category="COMMISSIONS" title="Dealer / Factory Commission" tone="blue">
            <p className="text-xs text-slate-600 mb-3">
              5–8% success fee on parts sold through the platform. 2% of the first 2 orders split back to the referrer.
              Funded from the transaction, not the buyer.
            </p>
            {commissions.length === 0 ? (
              <EmptyState title="No commissions yet" description="Commissions appear when a referred party's order completes." />
            ) : (
              <div className="space-y-3">
                {commissions.map((c: any) => (
                  <div key={c.id} className="p-3 rounded-xl border border-slate-200 bg-white">
                    <div className="flex items-center justify-between mb-1">
                      <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        {c.commission_basis}
                      </div>
                      <div className="text-xs font-bold text-green-700">₹{Number(c.commission_amount)}</div>
                    </div>
                    <StatusBadge status={c.status} />
                  </div>
                ))}
              </div>
            )}
          </ContentCard>

          {/* Funding model */}
          <ContentCard category="FUNDING MODEL" title="Where the Money Comes From" tone="white">
            <ul className="text-xs text-slate-600 space-y-2 list-disc pl-5">
              <li><strong>Emergency Restart Fee:</strong> ₹250–₹400 charged to panicked factory for urgent sourcing + Corridor Express delivery (paid only if part found).</li>
              <li><strong>Dead-Stock & Dealer Commission:</strong> 5–8% success fee on parts sold; 2% of first 2 orders split to the referrer.</li>
              <li><strong>Zero-Cash Credits:</strong> Referral rewards are platform credits (free express deliveries / priority SOS), not cash.</li>
            </ul>
          </ContentCard>
        </div>
      </div>
    </DashboardLayout>
  );
};

export default ReferralPage;
