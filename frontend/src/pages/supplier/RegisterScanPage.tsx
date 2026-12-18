import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FileText, FileImage, Upload, CheckCircle2, Loader2, Plus } from 'lucide-react';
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

export const RegisterScanPage: React.FC = () => {
  const [stage, setStage] = useState<'idle' | 'uploaded' | 'parsing' | 'review' | 'published'>('idle');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [file, setFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [fileType, setFileType] = useState<'image' | 'excel'>('image');

  const [scan, setScan] = useState<any>(null);
  const [items, setItems] = useState<any[]>([]);
  const [ocrText, setOcrText] = useState('');

  const [editItemId, setEditItemId] = useState<string | null>(null);
  const [editValues, setEditValues] = useState<Record<string, any>>({});

  const CATEGORIES = [
    { value: 'bearings', label: 'Bearings' },
    { value: 'belts_chains', label: 'Belts & Chains' },
    { value: 'motors', label: 'Motors' },
    { value: 'valves', label: 'Valves' },
    { value: 'sensors', label: 'Sensors' },
    { value: 'pumps', label: 'Pumps' },
    { value: 'hydraulics', label: 'Hydraulics' },
    { value: 'pneumatics', label: 'Pneumatics' },
    { value: 'electrical', label: 'Electrical' },
    { value: 'fasteners', label: 'Fasteners' },
    { value: 'other', label: 'Other' },
  ];

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const isImage = f.type.startsWith('image/');
    if (!isImage && !f.type.includes('spreadsheet') && !f.type.includes('excel') && f.type !== 'text/csv' && !f.name.match(/\.(xls|xlsx|csv)$/i)) {
      setError('Please upload an image (jpg/png) or Excel/CSV file.');
      return;
    }
    setFile(f);
    setFilePreview(URL.createObjectURL(f));
    setFileType(isImage ? 'image' : 'excel');
    setError('');
  };

  const handleUpload = async () => {
    if (!file) {
      setError('Select a register photo or Excel file first.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await api.post('/register-scans/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setScan(res.data.data.scan);
      setStage('uploaded');
      setNotice('Register scan uploaded. Run AI parsing to extract stock lines.');
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message ||
        'Upload failed';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleParse = async () => {
    if (!scan) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.post('/register-scans/parse', { registerScanId: scan.id });
      setItems(res.data.data.items || []);
      setOcrText(res.data.data.ocrRawText || '');
      setStage('review');
      setNotice(`AI parsed ${res.data.data.items?.length || 0} stock lines. Review and confirm each one.`);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message ||
        'Parsing failed';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const startEdit = (item: any) => {
    setEditItemId(item.id);
    setEditValues({
      partTitle: item.part_title,
      partNumber: item.part_number ?? '',
      brand: item.brand ?? '',
      category: item.category,
      quantity: item.suggested_quantity,
      unitPrice: item.suggested_unit_price ?? '',
    });
  };

  const cancelEdit = () => {
    setEditItemId(null);
    setEditValues({});
  };

  const handleConfirmItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editItemId) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.post('/register-scans/items/confirm', {
        parsedItemId: editItemId,
        partTitle: editValues.partTitle,
        partNumber: editValues.partNumber || null,
        brand: editValues.brand || null,
        category: editValues.category,
        quantity: Number(editValues.quantity),
        unitPrice: editValues.unitPrice ? Number(editValues.unitPrice) : null,
        confirm: true,
      });
      const updated = res.data.data.item;
      setItems((prev) => prev.map((i) => (i.id === editItemId ? { ...i, ...updated, is_confirmed: true } : i)));
      setEditItemId(null);
      setEditValues({});
      setNotice(`Confirmed "${updated.part_title}"${res.data.data.listingId ? ' and published as a live listing.' : ''}.`);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message ||
        'Confirm failed';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleSkip = (itemId: string) => {
    setItems((prev) => prev.map((i) => (i.id === itemId ? { ...i, is_confirmed: false } : i)));
  };

  const confirmedCount = items.filter((i) => i.is_confirmed).length;
  const totalCount = items.length;

  return (
    <DashboardLayout
      navItems={[
        { id: 'scan', label: 'Register Scan', icon: <FileText className="w-4 h-4" /> },
      ]}
      activeNav="scan"
      onSelectNav={() => {}}
    >
      <PageHeading
        eyebrow="REGISTER-PHOTO AI SCAN (OPTIONAL SUPPLY ONBOARDING)"
        title="Share Stock Without an ERP"
        subtitle="Photograph pages of your handwritten stock register or upload an ugly Excel sheet. AI parses approximate matches so imperfect data still becomes searchable."
      />

      {error && <ErrorState message={error} onRetry={() => setError('')} />}
      {notice && (
        <div className="mb-4 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" /> {notice}
        </div>
      )}

      {/* STAGE 1: Upload */}
      {stage === 'idle' && (
        <ContentCard category="STEP 1" title="Upload Register Photo or Excel" tone="blue" className="mb-6">
          <div className="flex flex-col items-center gap-4 py-8 border-2 border-dashed border-slate-300 rounded-2xl bg-slate-50/50 text-center">
            <Upload className="w-12 h-12 text-slate-400" />
            <p className="text-slate-600 max-w-md">
              Snap a photo of your handwritten stock register, or upload an Excel/CSV stock list. No cleaning needed — AI handles messy handwriting and bad column names.
            </p>
            <input
              type="file"
              accept=".jpg,.jpeg,.png,.pdf,.xls,.xlsx,.csv"
              onChange={handleFileChange}
              className="block w-full text-sm text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
            />
            {filePreview && file && (
              <div className="flex items-center gap-3 text-xs text-slate-500">
                <FileImage className="w-3 h-3" /> {file.name} ({fileType === 'image' ? 'image' : 'spreadsheet'})
              </div>
            )}
          </div>
          <div className="mt-6 flex gap-3">
            <Button onClick={handleUpload} loading={loading} className="flex-1">
              <Plus className="w-4 h-4" /> Upload Register
            </Button>
          </div>
        </ContentCard>
      )}

      {/* STAGE 2: Uploaded -> parse */}
      {stage === 'uploaded' && scan && (
        <ContentCard category="STEP 2" title="AI Parse Register" tone="pink" className="mb-6">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">Scan</div>
                <div className="font-mono font-bold text-slate-900">{scan.scan_number}</div>
              </div>
              <StatusBadge status={scan.status} label={scan.status} />
            </div>
            <p className="text-sm text-slate-600">
              The register is uploaded. Click <strong>Parse with AI</strong> to extract part names, numbers, brands, quantities, and prices as approximate searchable lines.
            </p>
            <Button onClick={handleParse} loading={loading} variant="danger" className="w-full">
              <Loader2 className="w-4 h-4" /> Parse with AI
            </Button>
          </div>
        </ContentCard>
      )}

      {/* STAGE 3: Review items */}
      {stage === 'review' && scan && (
        <div className="space-y-6">
          <ContentCard category="STEP 3" title="Review & Confirm Parsed Stock Lines" tone="blue" className="mb-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Parsed Lines</div>
                <div className="text-lg font-bold text-slate-900">{totalCount}</div>
              </div>
              <div className="text-right">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Confirmed</div>
                <div className="text-lg font-bold text-emerald-700">{confirmedCount} / {totalCount}</div>
              </div>
            </div>

            {ocrText && (
              <div className="mb-4 p-3 rounded-xl bg-slate-100 border border-slate-200">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">OCR Raw Text</div>
                <pre className="text-xs text-slate-600 font-mono overflow-x-auto whitespace-pre-wrap">{ocrText}</pre>
              </div>
            )}

            {items.length === 0 ? (
              <EmptyState title="No items parsed" description="The AI could not extract clear stock lines. Try a clearer photo or enter items manually." />
            ) : (
              <div className="space-y-3">
                {items.map((item) => (
                  <div key={item.id} className="p-4 rounded-xl border border-slate-200 bg-white">
                    {editItemId === item.id ? (
                      <form onSubmit={handleConfirmItem} className="space-y-4">
                        <div className="grid grid-cols-2 gap-3">
                          <FormField label="Part Name">
                            <input
                              required
                              value={editValues.partTitle}
                              onChange={(e) => setEditValues({ ...editValues, partTitle: e.target.value })}
                              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                            />
                          </FormField>
                          <FormField label="Part Number">
                            <input
                              value={editValues.partNumber}
                              onChange={(e) => setEditValues({ ...editValues, partNumber: e.target.value })}
                              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono bg-white"
                            />
                          </FormField>
                          <FormField label="Brand">
                            <input
                              value={editValues.brand}
                              onChange={(e) => setEditValues({ ...editValues, brand: e.target.value })}
                              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                            />
                          </FormField>
                          <FormField label="Category">
                            <Dropdown value={editValues.category} onChange={(e) => setEditValues({ ...editValues, category: e.target.value })} className="w-full">
                              {CATEGORIES.map((c) => (
                                <option key={c.value} value={c.value}>{c.label}</option>
                              ))}
                            </Dropdown>
                          </FormField>
                          <FormField label="Qty">
                            <input
                              type="number"
                              min={1}
                              value={editValues.quantity}
                              onChange={(e) => setEditValues({ ...editValues, quantity: e.target.value })}
                              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                            />
                          </FormField>
                          <FormField label="Price (₹)">
                            <input
                              type="number"
                              min={0}
                              step={0.01}
                              value={editValues.unitPrice}
                              onChange={(e) => setEditValues({ ...editValues, unitPrice: e.target.value })}
                              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                            />
                          </FormField>
                        </div>
                        <div className="flex gap-3">
                          <Button type="submit" variant="primary" loading={loading} className="flex-1">
                            Confirm & Publish
                          </Button>
                          <Button type="button" variant="secondary" onClick={cancelEdit} className="flex-1">
                            Cancel
                          </Button>
                        </div>
                      </form>
                    ) : (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <div className="font-semibold text-slate-900">{item.part_title}</div>
                          <div className="text-xs text-slate-500 font-mono">
                            {item.part_number ? `MPN: ${item.part_number}  •` : ''} {item.brand || 'Unbranded'}  •  {item.category}
                          </div>
                          <div className="text-xs text-slate-500 mt-1">{item.ai_notes}</div>
                          <div className="flex items-center gap-2 mt-2">
                            <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                              item.confidence_score >= 0.7
                                ? 'bg-emerald-100 text-emerald-800'
                                : item.confidence_score >= 0.4
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-rose-100 text-rose-800'
                            }`}>
                              Confidence {Math.round(Number(item.confidence_score) * 100)}%
                            </span>
                            <span className="text-xs text-slate-400">Qty {item.suggested_quantity}</span>
                            {item.suggested_unit_price && <span className="text-xs text-slate-400">₹{item.suggested_unit_price}</span>}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button size="sm" onClick={() => startEdit(item)}>
                            <EditIcon className="w-4 h-4" /> Edit
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </ContentCard>

          <div className="border-t border-slate-200 pt-6">
            <Button onClick={() => setStage('idle')} variant="secondary" className="w-full">
              New Scan
            </Button>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
};

function EditIcon({ className }: { className: string }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
    </svg>
  );
}

export default RegisterScanPage;
