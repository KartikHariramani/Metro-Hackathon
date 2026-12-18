import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  Award,
  CheckCircle2,
  Cog,
  Cpu,
  Factory,
  Gauge,
  Headphones,
  MapPin,
  Package,
  Search,
  ShieldCheck,
  Truck,
  Wrench,
  Zap,
} from 'lucide-react';

type FilterTab = 'all' | 'factory' | 'supplier' | 'driver';

const SECTORS = [
  { title: 'Bearings & Power Transmission', icon: <Cog className="w-4 h-4 text-white" />, bg: 'from-[#0F172A] to-blue-950', tag: 'Bearings & Shafts' },
  { title: 'Motors & Industrial Drives', icon: <Zap className="w-4 h-4 text-white" />, bg: 'from-blue-950 to-[#0F172A]', tag: 'AC/DC & VFD Drives' },
  { title: 'Valves & Hydraulics', icon: <Gauge className="w-4 h-4 text-white" />, bg: 'from-[#0F172A] to-blue-900', tag: 'Solenoid & Flow' },
  { title: 'Sensors & Automation', icon: <Cpu className="w-4 h-4 text-white" />, bg: 'from-blue-900 to-[#0F172A]', tag: 'Proximity & PLC' },
  { title: 'Belts, Chains & Conveyors', icon: <Wrench className="w-4 h-4 text-white" />, bg: 'from-slate-800 to-[#0F172A]', tag: 'Power Transmission' },
  { title: 'Pumps & Compressors', icon: <Factory className="w-4 h-4 text-white" />, bg: 'from-[#0F172A] to-slate-800', tag: 'Fluid Systems' },
];

const WORKFLOW_ITEMS = [
  { role: 'factory', step: '01', title: 'Search Nearby Stock', desc: 'Query by part number (MPN), brand, or nameplate OCR across verified local dealers.' },
  { role: 'factory', step: '02', title: 'Broadcast Urgent RFQ', desc: 'Flag requests as Normal, Urgent, or Production Stopping to alert nearby suppliers.' },
  { role: 'supplier', step: '03', title: 'Respond with Quotes', desc: 'Suppliers confirm live stock, pricing, and prep time in minutes.' },
  { role: 'factory', step: '04', title: 'Select & Reserve Stock', desc: 'Compare quotes side-by-side and place orders with atomic stock reservation.' },
  { role: 'driver', step: '05', title: 'Route-Matched Dispatch', desc: 'Local drivers travelling along compatible corridors accept low-detour delivery offers.' },
  { role: 'driver', step: '06', title: 'OTP-Verified Delivery', desc: '6-digit pickup and drop-off OTPs guarantee secure chain of custody.' },
] as const;

export const LandingPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<FilterTab>('all');

  const filteredWorkflow =
    activeTab === 'all' ? WORKFLOW_ITEMS : WORKFLOW_ITEMS.filter((w) => w.role === activeTab);

  return (
    <div className="min-h-screen bg-[var(--color-background)] text-[var(--color-text-primary)]">
      {/* Framed Atmospheric Hero — Unified Deep Navy & Royal Blue Palette */}
      <section
        id="home"
        className="relative bg-[#0F172A] text-white p-4 sm:p-8 lg:p-10 pb-28 sm:pb-32 overflow-hidden"
      >
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            backgroundImage:
              'radial-gradient(circle at 18% 25%, rgba(29, 78, 216, 0.45) 0%, transparent 52%), radial-gradient(circle at 78% 72%, rgba(59, 130, 246, 0.25) 0%, transparent 48%)',
          }}
        />

        <div className="relative max-w-7xl mx-auto rounded-[2rem] border border-white/20 bg-white/[0.03] backdrop-blur-md p-6 sm:p-10 lg:p-12 shadow-2xl">
          <header className="flex items-center justify-between gap-4 pb-10">
            <Link to="/" className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-blue-700 flex items-center justify-center shadow-lg shadow-blue-700/30">
                <Wrench className="w-4 h-4 text-white" />
              </div>
              <div className="leading-tight">
                <span className="font-bold text-base tracking-tight text-white">UdyogMitra</span>
                <span className="ml-2 text-[11px] font-medium text-blue-300">उद्योगमित्र</span>
              </div>
            </Link>

            <nav className="hidden lg:flex items-center gap-8 text-xs font-medium tracking-wide text-slate-300">
              <a href="#home" className="hover:text-white transition-colors">Home</a>
              <a href="#about" className="hover:text-white transition-colors">About</a>
              <a href="#categories" className="hover:text-white transition-colors">Spare Parts</a>
              <a href="#how-it-works" className="hover:text-white transition-colors">How It Works</a>
              <a href="#stakeholders" className="hover:text-white transition-colors">Partners</a>
              <Link to="/login" className="hover:text-white transition-colors">Login</Link>
            </nav>

            <div className="flex items-center gap-3">
              <Link to="/login" className="lg:hidden text-xs font-medium text-slate-200 hover:text-white">
                Login
              </Link>
              <Link
                to="/register"
                className="px-5 py-2.5 rounded-full bg-white text-[#0F172A] hover:bg-blue-700 hover:text-white text-xs font-bold transition-colors shadow-sm"
              >
                Get Started
              </Link>
            </div>
          </header>

          <div className="max-w-3xl pt-2 pb-12">
            <h1 className="text-5xl sm:text-6xl lg:text-7xl font-light tracking-tight leading-[1.03] text-white">
              Industrial
              <br />
              <span className="text-blue-400 font-normal">Supply</span>
              <br />
              Connected.
            </h1>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-10 pt-4">
            <div className="flex flex-col sm:flex-row sm:items-end gap-8 max-w-xl">
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-xs">
                Find nearby spare parts, connect with trusted local suppliers, and get faster
                deliveries through intelligent route-based logistics.
              </p>
              <div className="shrink-0">
                <div className="flex items-center gap-1.5 text-sm font-semibold text-blue-300">
                  <ShieldCheck className="w-4 h-4" />
                  <span>RLS &amp; OTP Secured</span>
                </div>
                <div className="text-[11px] text-slate-400">verified industrial network</div>
              </div>
            </div>

            <div className="w-full lg:w-[360px] rounded-2xl bg-[#0B1324]/80 backdrop-blur-xl border border-white/15 p-6 shadow-2xl space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-base font-semibold text-white">Route-Matched Dispatch</div>
                  <div className="text-xs text-slate-400 mt-0.5">Illustrative Corridor Architecture</div>
                </div>
                <Link
                  to="/register?role=supplier"
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-blue-700 flex items-center justify-center text-white transition-colors"
                  title="Become a Supplier"
                >
                  <ArrowUpRight className="w-4 h-4" />
                </Link>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Discovery</div>
                  <div className="font-medium text-white mt-0.5 flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-blue-400" /> PostGIS Radius
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Inventory</div>
                  <div className="font-medium text-white mt-0.5">Atomic Lock</div>
                </div>
                <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Verification</div>
                  <div className="font-medium text-slate-200 mt-0.5">6-Digit OTP</div>
                </div>
                <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Priority</div>
                  <div className="font-medium text-blue-300 mt-0.5">SOS Broadcast</div>
                </div>
              </div>

              <Link
                to="/register?role=factory"
                className="w-full py-3 rounded-full bg-blue-700 hover:bg-blue-600 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors shadow-lg shadow-blue-700/25"
              >
                <Search className="w-4 h-4" />
                Find Spare Parts
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Overlapping 3-Pillar Feature Strip */}
      <section className="relative z-20 -mt-16 px-4 sm:px-6">
        <div className="max-w-5xl mx-auto bg-white rounded-2xl shadow-xl border border-slate-200 border-b-4 border-b-blue-700 grid md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-100">
          <div className="p-7 text-center">
            <div className="w-11 h-11 rounded-xl bg-blue-700 text-white flex items-center justify-center mx-auto mb-3 shadow-md shadow-blue-700/20">
              <Award className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-slate-900">Fast Part Discovery</h3>
            <p className="text-xs text-slate-500 mt-1">
              Geospatial &amp; MPN search across verified regional suppliers.
            </p>
          </div>
          <div className="p-7 text-center">
            <div className="w-11 h-11 rounded-xl bg-blue-700 text-white flex items-center justify-center mx-auto mb-3 shadow-md shadow-blue-700/20">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-slate-900">Trusted Network</h3>
            <p className="text-xs text-slate-500 mt-1">
              Admin-verified factories, suppliers, and OTP-secured drivers.
            </p>
          </div>
          <div className="p-7 text-center">
            <div className="w-11 h-11 rounded-xl bg-blue-700 text-white flex items-center justify-center mx-auto mb-3 shadow-md shadow-blue-700/20">
              <Headphones className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-slate-900">Route-Matched Logistics</h3>
            <p className="text-xs text-slate-500 mt-1">
              Low-detour delivery via drivers already travelling your corridor.
            </p>
          </div>
        </div>
      </section>

      {/* About / Problem & Solution Split Section */}
      <section id="about" className="py-20 px-4 sm:px-6 max-w-6xl mx-auto">
        <div className="grid lg:grid-cols-2 gap-12 items-center">
          <div className="rounded-2xl bg-[#0F172A] text-white p-8 shadow-[4px_4px_0px_0px_#1D4ED8] border border-slate-800 space-y-6">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div>
                <div className="text-xs uppercase tracking-wider text-blue-400 font-bold">
                  Zero-Fleet Emergency Logistics
                </div>
                <div className="text-lg font-bold mt-1">Built for Industrial Clusters</div>
              </div>
              <span className="px-3 py-1 rounded-full bg-blue-700/30 text-blue-200 text-xs font-semibold">
                Real-Time
              </span>
            </div>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div className="p-4 rounded-xl bg-white/5 border border-white/10">
                <div className="text-slate-400 text-xs">Stock Freshness</div>
                <div className="font-semibold mt-1">Verified Timestamps</div>
              </div>
              <div className="p-4 rounded-xl bg-white/5 border border-white/10">
                <div className="text-slate-400 text-xs">Chain of Custody</div>
                <div className="font-semibold text-emerald-400 mt-1">Dual OTP Handoff</div>
              </div>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Every order reserves supplier stock atomically and pairs with a verified driver whose
              active journey passes within your acceptable detour window.
            </p>
          </div>

          <div>
            <div className="text-sm font-semibold text-blue-700 mb-1">
              Welcome to UdyogMitra • उद्योगमित्र
            </div>
            <h2 className="text-3xl font-bold text-slate-900 leading-snug">
              Always Powering Your Factory Uptime With Local Supply
            </h2>
            <p className="mt-4 text-sm text-slate-600 leading-relaxed">
              When a bearing, sensor, belt, motor, or valve fails, unplanned line stoppages halt
              production. Often the exact spare part is available a few kilometres away—but
              discovering it and arranging urgent transport takes hours.
            </p>
            <ul className="mt-6 space-y-2.5 text-sm text-slate-700">
              {[
                'Real-time inventory freshness indicators',
                'Side-by-side supplier quotation comparison',
                'Atomic stock reservation & 6-digit OTP verification',
                'Role-based access for Factories, Suppliers & Drivers',
              ].map((point) => (
                <li key={point} className="flex items-center gap-2.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-700 shrink-0" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* 6-Card Industrial Categories Grid */}
      <section id="categories" className="py-16 px-4 sm:px-6 bg-white border-y border-slate-200">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-10">
            <h2 className="text-3xl font-bold text-slate-900">Industrial Spare Categories</h2>
            <div className="w-12 h-1 bg-blue-700 mx-auto mt-3 rounded-full" />
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {SECTORS.map((sec) => (
              <Link
                key={sec.title}
                to="/register?role=factory"
                className="group bg-white rounded-2xl overflow-hidden border border-slate-200 shadow-[4px_4px_0px_0px_rgba(29,78,216,0.14)] hover:shadow-[4px_4px_0px_0px_#1D4ED8] transition-all"
              >
                <div className={`h-32 bg-gradient-to-br ${sec.bg} p-5 flex flex-col justify-between text-white`}>
                  <span className="text-[11px] font-mono uppercase tracking-wider text-blue-300">
                    {sec.tag}
                  </span>
                  <span className="text-xs text-slate-300 group-hover:text-white transition-colors">
                    Explore verified regional stock →
                  </span>
                </div>
                <div className="p-4 flex items-center gap-3 bg-white">
                  <div className="w-8 h-8 rounded-lg bg-blue-700 flex items-center justify-center shrink-0">
                    {sec.icon}
                  </div>
                  <span className="font-semibold text-sm text-slate-900">{sec.title}</span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Mid-Page Navy CTA Banner */}
      <section className="bg-[#0F172A] text-white py-12 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-6">
          <div>
            <h2 className="text-2xl font-bold">
              Need an urgent spare part or want to supply nearby factories?
            </h2>
            <p className="text-sm text-slate-300 mt-1">
              Join UdyogMitra today and connect directly with verified industrial partners.
            </p>
          </div>
          <Link
            to="/register"
            className="px-6 py-3 rounded-full bg-blue-700 hover:bg-blue-600 text-white font-semibold text-sm shrink-0 transition-colors"
          >
            Get Started Now
          </Link>
        </div>
      </section>

      {/* Filterable How It Works / Stakeholder Workflow */}
      <section id="how-it-works" className="py-20 px-4 sm:px-6 max-w-6xl mx-auto">
        <div className="text-center mb-8">
          <h2 className="text-3xl font-bold text-slate-900">How UdyogMitra Works</h2>
          <div className="w-12 h-1 bg-blue-700 mx-auto mt-3 rounded-full" />
          <p className="text-sm text-slate-500 mt-3">
            Filter the end-to-end industrial workflow by stakeholder role.
          </p>
        </div>

        <div className="flex flex-wrap justify-center gap-2 mb-10">
          {([
            ['all', 'All Steps'],
            ['factory', 'Factories'],
            ['supplier', 'Suppliers'],
            ['driver', 'Drivers'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setActiveTab(key)}
              className={`px-5 py-2 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                activeTab === key
                  ? 'bg-[#0F172A] text-white border-[#0F172A]'
                  : 'bg-white text-slate-700 border-slate-300 hover:border-blue-700'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredWorkflow.map((item) => (
            <div
              key={item.step}
              className="p-6 rounded-2xl bg-white border border-slate-200 border-t-4 border-t-blue-700 shadow-sm"
            >
              <div className="flex items-center justify-between mb-2">
                <span className="font-mono text-xs font-bold text-blue-700">STEP {item.step}</span>
                <span className="text-[11px] uppercase font-semibold text-slate-400">{item.role}</span>
              </div>
              <h3 className="font-bold text-slate-900">{item.title}</h3>
              <p className="text-sm text-slate-600 mt-1.5">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Three Stakeholder Cards */}
      <section id="stakeholders" className="py-16 px-4 sm:px-6 bg-white border-t border-slate-200">
        <div className="max-w-6xl mx-auto grid lg:grid-cols-3 gap-6">
          {[
            {
              icon: <Factory className="w-7 h-7 text-blue-700" />,
              title: 'For Factories',
              points: ['Search nearby verified stock', 'Broadcast urgent & SOS RFQs', 'Track live OTP-verified delivery'],
              to: '/register?role=factory',
              cta: 'Register Factory',
            },
            {
              icon: <Package className="w-7 h-7 text-blue-700" />,
              title: 'For Suppliers',
              points: ['Publish stock with freshness alerts', 'Receive real-time local requests', 'Fulfil orders without own fleet'],
              to: '/register?role=supplier',
              cta: 'Become a Supplier',
            },
            {
              icon: <Truck className="w-7 h-7 text-blue-700" />,
              title: 'For Drivers',
              points: ['Publish planned travel routes', 'Accept low-detour paid trips', 'Earn on existing journeys'],
              to: '/register?role=driver',
              cta: 'Join as Driver',
            },
          ].map((s) => (
            <div key={s.title} className="bg-[var(--color-background)] p-7 rounded-2xl border border-slate-200 shadow-[4px_4px_0px_0px_rgba(29,78,216,0.14)] flex flex-col justify-between">
              <div>
                {s.icon}
                <h3 className="text-xl font-bold text-slate-900 mt-4">{s.title}</h3>
                <ul className="mt-4 space-y-2 text-sm text-slate-600">
                  {s.points.map((p) => (
                    <li key={p} className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      {p}
                    </li>
                  ))}
                </ul>
              </div>
              <Link
                to={s.to}
                className="mt-6 inline-flex items-center gap-1.5 text-sm font-bold text-blue-700 hover:text-blue-800"
              >
                {s.cta} <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-[#0F172A] text-slate-400 py-8 px-4 sm:px-6 text-xs">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-white font-semibold">
            <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
            UdyogMitra (उद्योगमित्र) — Your Industrial Supply &amp; Logistics Partner
          </div>
          <span>© {new Date().getFullYear()} UdyogMitra • React, Express &amp; Supabase PostgreSQL</span>
        </div>
      </footer>
    </div>
  );
};
