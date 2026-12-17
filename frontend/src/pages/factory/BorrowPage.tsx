import React, { useCallback, useEffect, useState } from 'react';
import { Clock, CreditCard, Send, CheckCircle2, AlertTriangle, Plus } from 'lucide-react';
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

export const BorrowPage: React.FC = () => {
  const [loans, setLoans] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Request form state
  const [requestOpen, setRequestOpen] = useState(false);
  const [upiRefs, setUpiRefs] = useState<Record<string, string>>({});
  const [lenderOrgId, setLenderOrgId] = useState('');
  const [partTitle, setPartTitle] = useState('');
  const [partNumber, setPartNumber] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [upiHoldAmount, setUpiHoldAmount] = useState('0');
  const [borrowerNote, setBorrowerNote] = useState('');

  const [orgs, setOrgs] = useState<{ id: string; name: string }[]>([]);

  const fetchLoans = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/borrow/my');
      setLoans(res.data.data || []);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message ||
        'Failed to load borrow loans';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchOrgs = useCallback(async () => {
    try {
      const res = await api.get('/organisations');
      const data = res.data.data || [];
      setOrgs(
        data
          .filter((o: any) => o.type === 'factory' && o.id !== (res.data.data as any[])[0]?.id)
          .map((o: any) => ({ id: o.id, name: o.name }))
      );
    } catch {
      // ignore; request form will still work if user enters org id manually
    }
  }, []);

  useEffect(() => {
    fetchLoans();
    fetchOrgs();
  }, [fetchLoans, fetchOrgs]);

  // Mark overdue
  const now = Date.now();
  const statusWithOverdue = (loan: any) => {
    if (loan.status === 'active' && new Date(loan.due_at).getTime() < now) return 'overdue';
    return loan.status;
  };

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/borrow/request', {
        lenderOrgId,
        partTitle,
        partNumber: partNumber || null,
        quantity: Number(quantity) || 1,
        upiHoldAmount: Number(upiHoldAmount) || 0,
        borrowerNote,
      });
      setNotice('Borrow request sent. IOU created — replacement due in 48 hours.');
      setRequestOpen(false);
      setPartTitle('');
      setPartNumber('');
      setQuantity('1');
      setUpiHoldAmount('0');
      setBorrowerNote('');
      fetchLoans();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message ||
        'Borrow request failed';
      setError(msg);
    }
  };

  const handleApprove = async (loanId: string, upiReference: string) => {
    setError('');
    try {
      await api.post(`/borrow/${loanId}/approve`, { upiReference });
      setNotice(`IOU approved and UPI hold authorized. Part lent.`);
      fetchLoans();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message ||
        'Approve failed';
      setError(msg);
    }
  };

  const handleReturn = async (loanId: string) => {
    if (!window.confirm('Mark this loan as returned and release the UPI hold?')) return;
    setError('');
    try {
      await api.post(`/borrow/${loanId}/return`, {});
      setNotice('Replacement part returned. UPI hold released.');
      fetchLoans();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message ||
        'Return failed';
      setError(msg);
    }
  };

  const myLoans = loans.filter((l) => l.borrower_org_id === (loans[0]?.borrower_org_id || ''));
  // Can't know user org reliably here; split by role display instead

  const pendingApprovals = loans.filter((l) => l.status === 'requested');
  const activeLoans = loans.filter((l) => l.status === 'active' || statusWithOverdue(l) === 'overdue');
  const returnedLoans = loans.filter((l) => l.status === 'returned');

  return (
    <DashboardLayout
      navItems={[
        { id: 'borrow', label: 'Borrow & Replace', icon: <CreditCard className="w-4 h-4" /> },
      ]}
      activeNav="borrow"
      onSelectNav={() => {}}
    >
      <PageHeading
        eyebrow="BORROW & REPLACE IN 48 HOURS"
        title="Industrial Bhaichara Loan"
        subtitle="Lend a backup spare part to a neighbour with a digital IOU + refundable UPI hold. Replace within 48 hours."
      />

      {error && <ErrorState message={error} onRetry={fetchLoans} />}
      {notice && (
        <div className="mb-4 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" /> {notice}
        </div>
      )}

      <div className="grid lg:grid-cols-4 gap-6 mb-6">
        <StatCard label="Pending Approvals" value={pendingApprovals.length} tone="pink" icon={<Clock className="w-5 h-5" />} />
        <StatCard label="Active Loans" value={activeLoans.length} tone="blue" icon={<CreditCard className="w-5 h-5" />} />
        <StatCard label="Returned" value={returnedLoans.length} tone="green" icon={<CheckCircle2 className="w-5 h-5" />} />
        <StatCard label="Overdue" value={loans.filter((l) => statusWithOverdue(l) === 'overdue').length} tone="pink" icon={<AlertTriangle className="w-5 h-5" />} />
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Lender: incoming requests to approve */}
          <ContentCard category="INCOMING REQUESTS" title="Approve Borrow Requests" tone="pink">
            {pendingApprovals.length === 0 ? (
              <EmptyState title="No pending requests" description="No neighbouring factory has asked to borrow a part from you." />
            ) : (
              <div className="space-y-3">
                {pendingApprovals.map((loan) => (
                  <div key={loan.id} className="p-4 rounded-xl border border-slate-200 bg-white">
                    <div className="flex items-center justify-between mb-2">
                      <div>
                        <div className="font-semibold text-slate-900">{loan.part_title}</div>
                        <div className="text-xs text-slate-500 font-mono">
                          {loan.loan_number} • Qty {loan.quantity} • {loan.borrowerOrgName || 'Neighbouring factory'}
                        </div>
                        {loan.borrower_note && (
                          <div className="text-xs text-slate-600 mt-1">"{loan.borrower_note}"</div>
                        )}
                      </div>
                      <div className="text-right">
                        <div className="text-xs font-bold text-slate-700">₹{Number(loan.upi_hold_amount || 0).toLocaleString()}</div>
                        <div className="text-[10px] text-slate-400 uppercase">UPI hold</div>
                      </div>
                    </div>
                    <div className="mt-3 flex gap-2">
                      <input
                        type="text"
                        placeholder="UPI reference (e.g. UPI123456)"
                        value={upiRefs[loan.id] || ''}
                        onChange={(e) =>
                          setUpiRefs({ ...upiRefs, [loan.id]: e.target.value })
                        }
                        className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                      />
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => handleApprove(loan.id, upiRefs[loan.id])}
                        disabled={!upiRefs[loan.id]}
                      >
                        Approve & Lend
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </ContentCard>

          {/* Active loans: borrower returns replacement */}
          <ContentCard category="MY LOANS" title="Active Borrow Loans" tone="blue">
            {activeLoans.length === 0 ? (
              <EmptyState title="No active loans" description="You have no active borrow or lend loans." />
            ) : (
              <div className="space-y-3">
                {activeLoans.map((loan) => {
                  const overdue = statusWithOverdue(loan) === 'overdue';
                  return (
                    <div key={loan.id} className="p-4 rounded-xl border border-slate-200 bg-white">
                      <div className="flex items-center justify-between mb-2">
                        <div>
                          <div className="font-semibold text-slate-900">{loan.part_title}</div>
                          <div className="text-xs text-slate-500 font-mono">
                            {loan.loan_number} • {loan.lenderOrgName || 'Lender'}
                          </div>
                          {overdue && (
                            <div className="text-xs font-bold text-rose-600 mt-1">OVERDUE — replace immediately</div>
                          )}
                        </div>
                        <div className="text-right">
                          <div className="text-xs font-bold text-slate-700">
                            Due {new Date(loan.due_at).toLocaleDateString()}
                          </div>
                        </div>
                      </div>
                      <div className="mt-3 flex gap-2">
                        <Button
                          size="sm"
                          variant={overdue ? 'danger' : 'primary'}
                          onClick={() => handleReturn(loan.id)}
                        >
                          {overdue ? 'Mark Returned (Overdue)' : 'Return Replacement'}
                        </Button>
                        <Button size="sm" variant="secondary" onClick={() => {}}>
                          Call Lender
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </ContentCard>
        </div>

        <div className="lg:col-span-1 space-y-6">
          {/* Request form */}
          <ContentCard category="REQUEST LOAN" title="Borrow from a Neighbour" tone="blue">
            <Button
              variant="secondary"
              onClick={() => setRequestOpen(!requestOpen)}
              className="w-full text-sm"
            >
              {requestOpen ? (
                'Hide Form'
              ) : (
                <>
                  <Plus className="w-4 h-4" /> Request to Borrow
                </>
              )}
            </Button>
            {requestOpen && (
              <form onSubmit={handleRequest} className="mt-4 space-y-3">
                <FormField label="Lender Factory">
                  <Dropdown
                    value={lenderOrgId}
                    onChange={(e) => setLenderOrgId(e.target.value)}
                    className="w-full"
                  >
                    <option value="">Select neighbouring factory</option>
                    {orgs.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name}
                      </option>
                    ))}
                  </Dropdown>
                </FormField>
                <FormField label="Part Name">
                  <input
                    required
                    value={partTitle}
                    onChange={(e) => setPartTitle(e.target.value)}
                    placeholder="e.g. SKF 6205 bearing"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  />
                </FormField>
                <div className="grid grid-cols-2 gap-3">
                  <FormField label="Part Number (MPN)">
                    <input
                      value={partNumber}
                      onChange={(e) => setPartNumber(e.target.value)}
                      placeholder="6205-2RS"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono bg-white"
                    />
                  </FormField>
                  <FormField label="Qty">
                    <input
                      type="number"
                      min={1}
                      value={quantity}
                      onChange={(e) => setQuantity(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                    />
                  </FormField>
                </div>
                <FormField label="Refundable UPI Hold Amount (₹)">
                  <input
                    type="number"
                    min={0}
                    step={0.01}
                    value={upiHoldAmount}
                    onChange={(e) => setUpiHoldAmount(e.target.value)}
                    placeholder="0"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  />
                  <p className="text-xs text-slate-500 mt-1">
                    Held until you return a replacement part within 48 hours. Refunded on return.
                  </p>
                </FormField>
                <FormField label="Note to Lender">
                  <input
                    value={borrowerNote}
                    onChange={(e) => setBorrowerNote(e.target.value)}
                    placeholder="Urgent — line down, returning in 48h"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  />
                </FormField>
                <Button type="submit" variant="danger" className="w-full">
                  <Send className="w-4 h-4" /> Send Borrow Request
                </Button>
              </form>
            )}
          </ContentCard>

          <ContentCard category="HOW IT WORKS" title="Bhaichara Terms" tone="white">
            <ul className="text-xs text-slate-600 space-y-2 list-disc pl-5">
              <li>No GST paperwork for small ₹500 loans.</li>
              <li>Refundable UPI hold protects the lender.</li>
              <li>Return a replacement part within 48 hours.</li>
              <li>"Save your neighbour's shift today; tomorrow they save yours."</li>
            </ul>
          </ContentCard>
        </div>
      </div>
    </DashboardLayout>
  );
};

export default BorrowPage;
