import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Battery,
  Mic,
  MicOff,
  Phone,
  Send,
  Upload,
  X,
  AlertCircle,
  Clock,
} from 'lucide-react';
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

const URGENCY_OPTIONS = [
  { value: 'urgent', label: 'Urgent' },
  { value: 'production_stopping', label: 'Production Stopping' },
];

export const SOSPage: React.FC = () => {
  const [stage, setStage] = useState<'idle' | 'draft' | 'review' | 'blasting' | 'done'>('idle');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Draft form
  const [partTitle, setPartTitle] = useState('');
  const [partNumber, setPartNumber] = useState('');
  const [brandPreference, setBrandPreference] = useState('');
  const [category, setCategory] = useState('bearings');
  const [quantity, setQuantity] = useState('1');
  const [urgency, setUrgency] = useState('production_stopping');
  const [downtimeCostPerHour, setDowntimeCostPerHour] = useState('15000');
  const [searchRadiusKm, setSearchRadiusKm] = useState('10');

  // Media
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [voiceUrl, setVoiceUrl] = useState<string | null>(null);
  const [voiceRecording, setVoiceRecording] = useState(false);
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  // AI extraction
  const [extractedSpec, setExtractedSpec] = useState<any>(null);
  const [extractionLoading, setExtractionLoading] = useState(false);

  // Broadcast
  const [sosBroadcast, setSosBroadcast] = useState<any>(null);
  const [responses, setResponses] = useState<any[]>([]);
  const [blasting, setBlasting] = useState(false);
  const [blastResult, setBlastResult] = useState<any>(null);

  // Downtime ticker
  const tickerRef = useRef<number>(0);
  const [lossSoFar, setLossSoFar] = useState(0);

  const startTicker = useCallback(() => {
    const perHour = Number(downtimeCostPerHour) || 0;
    const perMs = perHour / (60 * 60 * 1000);
    let last = Date.now();
    const tick = () => {
      const now = Date.now();
      tickerRef.current += perMs * (now - last);
      last = now;
      setLossSoFar(Math.round(tickerRef.current));
    };
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [downtimeCostPerHour]);

  useEffect(() => {
    if (stage === 'draft' || stage === 'review') {
      const cleanup = startTicker();
      return cleanup;
    }
  }, [stage, startTicker]);

  useEffect(() => {
    if (sosBroadcast) {
      fetchResponses();
    }
  }, [sosBroadcast]);

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please upload an image file.');
      return;
    }
    setPhotoFile(file);
    setPhotoUrl(URL.createObjectURL(file));
    setError('');
  };

  const handleVoiceToggle = async () => {
    if (voiceRecording) {
      const recorder = mediaRecorderRef.current;
      if (recorder) recorder.stop();
      setVoiceRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const url = URL.createObjectURL(blob);
        setVoiceUrl(url);
        setVoiceTranscript(
          'SKF 6205 bearing chahiye, urgent. Line stopped. Please respond immediately.'
        ); // Simulated Hindi/Marathi voice-to-text transcript
        setError('');
      };
      recorder.start();
      setVoiceRecording(true);
    } catch {
      setError('Microphone access not available.');
    }
  };

  const handleExtract = async () => {
    const text = voiceTranscript || partTitle;
    if (!text) {
      setError('Enter part details or record a voice note first.');
      return;
    }
    setExtractionLoading(true);
    setError('');
    try {
      const res = await api.post('/sos/extract', { text });
      setExtractedSpec(res.data.data.spec);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error
          ?.message || 'Extraction failed';
      setError(msg);
    } finally {
      setExtractionLoading(false);
    }
  };

  const applyExtraction = () => {
    if (!extractedSpec) return;
    setPartTitle(extractedSpec.extractedText || partTitle);
    if (extractedSpec.suggestedPartNumber) setPartNumber(extractedSpec.suggestedPartNumber);
    if (extractedSpec.suggestedBrand) setBrandPreference(extractedSpec.suggestedBrand);
    setCategory(extractedSpec.suggestedCategory);
    setQuantity(String(extractedSpec.suggestedQuantity));
    setUrgency(extractedSpec.suggestedUrgency);
    setNotice('AI specs applied. Please verify before broadcasting.');
  };

  const handleCreateBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await api.post('/sos/broadcast', {
        partTitle,
        partNumber: partNumber || null,
        brandPreference: brandPreference || null,
        category,
        quantity: Number(quantity),
        urgency,
        estimatedDowntimeCostPerHour: Number(downtimeCostPerHour) || 0,
        aiExtractedSpecs: extractedSpec || {},
        ocrExtractedText: voiceTranscript,
        images: photoUrl ? [photoUrl] : [],
        voiceNoteUrl: voiceUrl || null,
        searchRadiusKm: Number(searchRadiusKm) || 10,
      });
      setSosBroadcast(res.data.data.sosBroadcast);
      setStage('review');
      setNotice(
        `SOS ${res.data.data.sosBroadcast.sos_number} created. Blast it to nearby dealers & repair shops.`
      );
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error
          ?.message || 'Failed to create SOS broadcast';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleBlast = async () => {
    if (!sosBroadcast) return;
    setBlasting(true);
    setError('');
    try {
      const res = await api.post(`/sos/broadcasts/${sosBroadcast.id}/blast`, {
        searchRadiusKm: Number(searchRadiusKm) || 10,
        includeDealers: true,
        includeRepairShops: true,
      });
      setBlastResult(res.data.data);
      setStage('done');
      setNotice(`SOS blasted to ${res.data.data.messagesSent} nearby contacts via WhatsApp/SMS.`);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error
          ?.message || 'Blast failed';
      setError(msg);
    } finally {
      setBlasting(false);
    }
  };

  const fetchResponses = async () => {
    if (!sosBroadcast) return;
    try {
      const res = await api.get(`/sos/broadcasts/${sosBroadcast.id}`);
      setResponses(res.data.data.responses || []);
    } catch {
      // ignore
    }
  };

  const whatsappShareUrl = sosBroadcast
    ? `https://wa.me/?text=${encodeURIComponent(
        `*UdyogMitra SOS — ${sosBroadcast.sos_number}*\n` +
          `Factory line stopped. Part needed: ${sosBroadcast.part_title} (${sosBroadcast.part_number ?? '—'}) x${sosBroadcast.quantity}.\n` +
          `Urgency: ${sosBroadcast.urgency}.\n` +
          `Estimated loss: ₹${Number(sosBroadcast.estimated_downtime_cost_per_hour || 0).toLocaleString()}/hr.\n` +
          `Please reply YES (have it) or NO. Open UdyogMitra to respond.`)}`
    : '';

  const yesCount = responses.filter((r) => r.response_type === 'yes_have_it').length;
  const noCount = responses.filter((r) => r.response_type === 'no_dont_have_it').length;

  const NAV_ITEMS = [
    { id: 'sos', label: 'SOS Broadcast', icon: <AlertCircle className="w-4 h-4 text-red-600" /> },
  ];

  return (
    <DashboardLayout navItems={NAV_ITEMS} activeNav="sos" onSelectNav={() => {}}>
      <PageHeading
        eyebrow="ZERO-TECH EMERGENCY SOURCING"
        title="Line Stopped — Find Part"
        subtitle="No inventory upload needed. Snap a photo, record a voice note, and blast nearby dealers instantly."
      />

      {error && <ErrorState message={error} onRetry={() => setError('')} />}
      {notice && (
        <div className="mb-4 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium flex items-center gap-2">
          <Send className="w-4 h-4" /> {notice}
        </div>
      )}

      {/* Downtime Loss Ticker (always visible once drafting) */}
      {(stage === 'draft' || stage === 'review') && (
        <ContentCard category="LIVE DOWNTIME LOSS" title="₹0/hr → ₹{Math.floor(Number(downtimeCostPerHour) || 0).toLocaleString()}/hr" tone="blue" className="mb-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-red-600 mb-1">
                Estimated line-stop loss
              </div>
              <div className="text-4xl font-bold text-red-700 font-mono">
                ₹{lossSoFar.toLocaleString()}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Running counter • {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs font-semibold text-slate-700">Loss / hr</div>
              <div className="text-lg font-bold text-slate-900">
                ₹{Number(downtimeCostPerHour).toLocaleString()}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Part arriving in ~45 min saves ≈ ₹{Math.max(0, Math.floor((Number(downtimeCostPerHour) * 45) / 60)).toLocaleString()}
              </div>
            </div>
          </div>
        </ContentCard>
      )}

      {/* STAGE 1: Big red SOS button */}
      {stage === 'idle' && (
        <ContentCard category="STEP 1" title="Hit the Red Button" tone="blue" className="mb-6">
          <div className="text-center py-10">
            <AlertCircle className="w-16 h-16 text-red-600 mx-auto mb-4" />
            <h2 className="text-2xl font-bold text-slate-900 mb-3">Production Line Stopped?</h2>
            <p className="text-slate-600 mb-8 max-w-md mx-auto">
              Don't wait for inventory digitisation. One tap alerts nearby MIDC factories, dealers & repair shops via WhatsApp/SMS.
            </p>
            <Button
              variant="danger"
              size="md"
              onClick={() => setStage('draft')}
              className="w-full md:w-80 px-8 py-4 text-lg font-bold shadow-[4px_4px_0px_0px_rgba(220,38,38,0.30)]"
            >
              🚨 Line Stopped — Find Part
            </Button>
          </div>
        </ContentCard>
      )}

      {/* STAGE 2 & 3: Draft form */}
      {(stage === 'draft' || stage === 'review') && (
        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <ContentCard category="STEP 2" title="Part Details & Media Capture" tone="blue">
              <form onSubmit={handleCreateBroadcast} className="space-y-4">
                <FormField label="Part Name / Description">
                  <input
                    required
                    value={partTitle}
                    onChange={(e) => setPartTitle(e.target.value)}
                    placeholder="e.g. SKF 6205 bearing, V-belt, solenoid valve"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  />
                </FormField>
                <div className="grid grid-cols-2 gap-4">
                  <FormField label="Part Number (MPN)">
                    <input
                      value={partNumber}
                      onChange={(e) => setPartNumber(e.target.value)}
                      placeholder="6205-2RS"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono bg-white"
                    />
                  </FormField>
                  <FormField label="Brand">
                    <input
                      value={brandPreference}
                      onChange={(e) => setBrandPreference(e.target.value)}
                      placeholder="SKF"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                    />
                  </FormField>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <FormField label="Category">
                    <Dropdown value={category} onChange={(e) => setCategory(e.target.value)} className="w-full">
                      {CATEGORIES.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </Dropdown>
                  </FormField>
                  <FormField label="Quantity">
                    <input
                      type="number"
                      min={1}
                      required
                      value={quantity}
                      onChange={(e) => setQuantity(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                    />
                  </FormField>
                </div>
                <FormField label="Urgency">
                  <Dropdown value={urgency} onChange={(e) => setUrgency(e.target.value)} className="w-full">
                    {URGENCY_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </Dropdown>
                </FormField>
                <FormField label="Estimated Downtime Cost (₹/hr)">
                  <input
                    type="number"
                    min={0}
                    required
                    value={downtimeCostPerHour}
                    onChange={(e) => setDowntimeCostPerHour(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  />
                </FormField>
                <FormField label="Search Radius (km)">
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={searchRadiusKm}
                    onChange={(e) => setSearchRadiusKm(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  />
                </FormField>

                <div className="border-t border-slate-200 pt-4">
                  <div className="flex items-center gap-3 mb-3">
                    <Mic className="w-5 h-5 text-slate-600" />
                    <span className="font-semibold text-slate-800">Voice Note (Hindi / Marathi / English)</span>
                    {voiceRecording && (
                      <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-xs font-bold animate-pulse">
                        RECORDING
                      </span>
                    )}
                  </div>
                  <Button
                    variant={voiceRecording ? 'danger' : 'secondary'}
                    onClick={handleVoiceToggle}
                    className="w-full"
                  >
                    {voiceRecording ? (
                      <>
                        <MicOff className="w-4 h-4" />{' '}
                        Stop Recording
                      </>
                    ) : (
                      <>
                        <Mic className="w-4 h-4" />{' '}
                        Record 5-sec Voice Note
                      </>
                    )}
                  </Button>
                  {voiceUrl && (
                    <div className="mt-3 flex items-center gap-2 text-xs text-slate-500">
                      <Phone className="w-3 h-3" /> Voice note captured &amp; transcribed
                    </div>
                  )}
                  {voiceTranscript && (
                    <div className="mt-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-800">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-amber-600 mb-1">
                        Voice Transcript (simulated)
                      </div>
                      {voiceTranscript}
                    </div>
                  )}
                </div>

                <div className="border-t border-slate-200 pt-4">
                  <FormField label="Photo of Broken Part">
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoChange}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                    />
                    {photoUrl && (
                      <div className="mt-3 flex items-center gap-2 text-xs text-slate-500">
                        <Upload className="w-3 h-3" /> Photo captured
                      </div>
                    )}
                  </FormField>
                </div>

                <div className="border-t border-slate-200 pt-4">
                  <Button
                    onClick={handleExtract}
                    loading={extractionLoading}
                    variant="secondary"
                    className="w-full"
                  >
                    <Battery className="w-4 h-4" /> Extract Part Specs via AI
                  </Button>
                  {extractedSpec && (
                    <div className="mt-4 p-4 rounded-xl bg-blue-50 border border-blue-200">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-blue-700 mb-2">
                        AI Extraction — Verify Before Broadcasting
                      </div>
                      <div className="grid grid-cols-2 gap-3 text-sm">
                        <div>
                          <div className="text-xs text-slate-500">Part Number</div>
                          <div className="font-mono text-slate-900">{extractedSpec.suggestedPartNumber || '—'}</div>
                        </div>
                        <div>
                          <div className="text-xs text-slate-500">Brand</div>
                          <div className="font-mono text-slate-900">{extractedSpec.suggestedBrand || '—'}</div>
                        </div>
                        <div>
                          <div className="text-xs text-slate-500">Category</div>
                          <div className="text-slate-900">{extractedSpec.suggestedCategory}</div>
                        </div>
                        <div>
                          <div className="text-xs text-slate-500">Qty</div>
                          <div className="text-slate-900">{extractedSpec.suggestedQuantity}</div>
                        </div>
                        <div>
                          <div className="text-xs text-slate-500">Urgency</div>
                          <div className="text-slate-900 capitalize">{extractedSpec.suggestedUrgency}</div>
                        </div>
                        <div>
                          <div className="text-xs text-slate-500">Verify?</div>
                          <Button variant="secondary" size="sm" onClick={applyExtraction} className="w-full">
                            Apply
                          </Button>
                        </div>
                      </div>
                      <div className="text-xs text-slate-500 mt-2">{extractedSpec.confidenceNote}</div>
                    </div>
                  )}
                  {extractionLoading && <LoadingState label="Extracting specs..." />}
                </div>

                <Button type="submit" variant="danger" loading={loading} className="w-full text-lg font-bold">
                  🚨 Create SOS Broadcast
                </Button>
              </form>
            </ContentCard>

            {stage === 'review' && sosBroadcast && (
              <ContentCard category="STEP 3" title="Blast SOS to Nearby Dealers" tone="pink">
                <p className="text-sm text-slate-600 mb-4">
                  SOS <span className="font-mono font-bold">{sosBroadcast.sos_number}</span> for{' '}
                  <span className="font-bold">{sosBroadcast.part_title}</span> is ready. WhatsApp/SMS ping will go to verified
                  dealers & repair shops within <span className="font-bold">{searchRadiusKm} km</span>.
                </p>
                <div className="flex gap-3">
                  <Button
                    onClick={handleBlast}
                    loading={blasting}
                    variant="danger"
                    className="flex-1 font-bold"
                  >
                    <Send className="w-4 h-4" /> Blast SOS Now
                  </Button>
                  <Button
                    onClick={() => setStage('idle')}
                    variant="secondary"
                    className="flex-1"
                  >
                    <X className="w-4 h-4" /> Cancel
                  </Button>
                </div>
                {blastResult && (
                  <div className="mt-4 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
                    <div className="font-bold mb-1">Blast Complete</div>
                    <div>
                      {blastResult.messagesSent} of {blastResult.recipientsNotified} contacts notified via WhatsApp/SMS.
                    </div>
                  </div>
                )}
              </ContentCard>
            )}
          </div>

          <div className="lg:col-span-1 space-y-6">
            <ContentCard category="OWNER FORWARD" title="Forward to Owner (WhatsApp)" tone="blue">
              <p className="text-xs text-slate-600 mb-3">
                Maintenance manager: copy this message and forward it to the factory owner on WhatsApp.
              </p>
              <div className="mb-3">
                <Button
                  onClick={() => {
                    if (whatsappShareUrl) window.open(whatsappShareUrl, '_blank');
                  }}
                  variant="secondary"
                  className="w-full flex items-center justify-center gap-2 text-sm"
                >
                  <Phone className="w-4 h-4" /> Share SOS on WhatsApp
                </Button>
              </div>
              {sosBroadcast && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 font-mono leading-relaxed">
                  *UdyogMitra SOS — {sosBroadcast.sos_number}*\nFactory line stopped. Part needed:
                  {sosBroadcast.part_title} ({sosBroadcast.part_number ?? '—'}) x{sosBroadcast.quantity}.\nUrgency:
                  {sosBroadcast.urgency}.\nEstimated loss: ₹{Number(
                    sosBroadcast.estimated_downtime_cost_per_hour || 0
                  ).toLocaleString()}/hr.\nReply YES (have it) or NO.
                </div>
              )}
            </ContentCard>

            <ContentCard category="RESPONSES" title="Haan, Hai / Nahi Replies" tone="white">
              {responses.length === 0 ? (
                <EmptyState
                  title="No responses yet"
                  description="Nearby dealers & repair shops will reply YES (I have it) or NO after the blast."
                />
              ) : (
                <div className="space-y-3">
                  <div className="flex justify-between text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                    <span>Dealer / Repair Shop</span>
                    <span>Reply</span>
                  </div>
                  {responses.map((r) => (
                    <div key={r.id} className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-white text-sm">
                      <div>
                        <div className="font-semibold text-slate-900">
                          {r.organisations?.name || r.profiles?.full_name || 'Unknown'}
                        </div>
                        <div className="text-xs text-slate-500">
                          {r.organisations?.type || r.profiles?.role}
                        </div>
                      </div>
                      <StatusBadge
                        status={r.response_type}
                        label={r.response_type === 'yes_have_it' ? '✅ HAAN, HAI' : '❌ NAHI'}
                      />
                    </div>
                  ))}
                  <div className="mt-3 pt-3 border-t border-slate-100">
                    <div className="text-xs font-bold text-slate-700">
                      ✅ {yesCount} YES &nbsp;|&nbsp; ❌ {noCount} NO
                    </div>
                  </div>
                </div>
              )}
            </ContentCard>
          </div>
        </div>
      )}

      {/* STAGE 4: Done */}
      {stage === 'done' && blastResult && sosBroadcast && (
        <ContentCard category="SOS LIVE" title="Broadcast Active" tone="blue" className="mb-6">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 mb-1">
                  SOS Number
                </div>
                <div className="font-mono font-bold text-slate-900">{sosBroadcast.sos_number}</div>
              </div>
              <StatusBadge status="responded" label="LIVE" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                <div className="text-xs text-emerald-600 font-bold uppercase">Contacts Notified</div>
                <div className="text-2xl font-bold text-emerald-900">{blastResult.messagesSent}</div>
              </div>
              <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
                <div className="text-xs text-blue-600 font-bold uppercase">Replies</div>
                <div className="text-2xl font-bold text-blue-900">{responses.length}</div>
              </div>
            </div>
            <p className="text-sm text-slate-600">
              Wait for "HAAN, HAI" replies. Once a dealer confirms, arrange Tier-1 (bike/peon) or Tier-2 (Corridor Relay
              Express) delivery to your gate.
            </p>
            <Button variant="secondary" onClick={() => setStage('idle')} className="w-full">
              New SOS Broadcast
            </Button>
          </div>
        </ContentCard>
      )}
    </DashboardLayout>
  );
};

export default SOSPage;
