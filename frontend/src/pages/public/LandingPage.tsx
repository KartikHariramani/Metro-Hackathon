import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Factory,
  MapPin,
  Package,
  Search,
  ShieldCheck,
  Truck,
  Wrench,
} from 'lucide-react';

export const LandingPage: React.FC = () => {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-slate-900 flex items-center justify-center shadow-[3px_3px_0px_0px_#1D4ED8]">
              <Wrench className="w-4 h-4 text-white" />
            </div>
            <div>
              <span className="font-bold text-slate-900 text-lg tracking-tight">UdyogMitra</span>
              <span className="ml-2 text-xs font-semibold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-full border border-blue-200">
                उद्योगमित्र
              </span>
            </div>
          </Link>

          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#home" className="hover:text-slate-900">Home</a>
            <a href="#how-it-works" className="hover:text-slate-900">How It Works</a>
            <a href="#factories" className="hover:text-slate-900">For Factories</a>
            <a href="#suppliers" className="hover:text-slate-900">For Suppliers</a>
            <a href="#drivers" className="hover:text-slate-900">For Drivers</a>
            <a href="#about" className="hover:text-slate-900">About</a>
          </nav>

          <div className="flex items-center gap-3">
            <Link to="/login" className="px-4 py-2 text-sm font-semibold text-slate-700 hover:text-slate-900">
              Login
            </Link>
            <Link
              to="/register"
              className="px-5 py-2 text-sm font-semibold rounded-full bg-blue-700 text-white hover:bg-blue-800 shadow-[3px_3px_0px_0px_#0F172A]"
            >
              Get Started
            </Link>
          </div>
        </div>
      </header>

      <section id="home" className="bg-slate-900 text-white py-20 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto grid lg:grid-cols-2 gap-12 items-center">
          <div>
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-blue-900/70 border border-blue-700 text-blue-200 text-xs font-semibold mb-6">
              <ShieldCheck className="w-4 h-4" />
              Your Industrial Supply &amp; Logistics Partner
            </div>
            <h1 className="text-4xl sm:text-5xl font-bold tracking-tight leading-tight">
              Your Industrial Needs, Connected in One Place.
            </h1>
            <p className="mt-5 text-lg text-slate-300 leading-relaxed max-w-xl">
              Find nearby spare parts, connect with trusted suppliers and get faster deliveries through
              intelligent local logistics.
            </p>
            <div className="mt-8 flex flex-wrap gap-4">
              <Link
                to="/register?role=factory"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-blue-600 hover:bg-blue-700 font-semibold text-white shadow-[4px_4px_0px_0px_#FFFFFF]"
              >
                <Search className="w-4 h-4" />
                Find Spare Parts
              </Link>
              <Link
                to="/register?role=supplier"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-slate-800 hover:bg-slate-700 border border-slate-600 font-semibold text-white"
              >
                Become a Supplier
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

          <div className="bg-white text-slate-900 rounded-3xl p-7 border border-slate-200 shadow-[6px_6px_0px_0px_#1D4ED8] space-y-4">
            <div className="text-[11px] font-bold uppercase tracking-widest text-blue-700">
              Route-Matched Industrial Delivery
            </div>
            <h3 className="text-xl font-bold">SKF 6205-2RS Ball Bearing (x4)</h3>
            <p className="text-sm text-slate-600">
              Matched to a verified driver already travelling from Hingna MIDC toward MIHAN SEZ with a
              4.2 km detour.
            </p>
            <div className="grid grid-cols-3 gap-3 pt-3 border-t border-slate-100 text-xs">
              <div className="p-3 rounded-xl bg-blue-50">
                <div className="text-slate-500">Supplier</div>
                <div className="font-bold text-slate-900 mt-0.5">Hingna MIDC</div>
              </div>
              <div className="p-3 rounded-xl bg-pink-50">
                <div className="text-slate-500">Factory</div>
                <div className="font-bold text-slate-900 mt-0.5">MIHAN SEZ</div>
              </div>
              <div className="p-3 rounded-xl bg-emerald-50">
                <div className="text-slate-500">Verification</div>
                <div className="font-bold text-emerald-700 mt-0.5">6-Digit OTP</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="about" className="py-16 px-4 sm:px-6 max-w-7xl mx-auto grid md:grid-cols-2 gap-6">
        <div className="bg-white p-7 rounded-2xl border border-slate-200 shadow-[4px_4px_0px_0px_rgba(29,78,216,0.18)]">
          <div className="text-xs font-bold uppercase tracking-wider text-red-600 mb-2">The Missing Spare Part</div>
          <h2 className="text-2xl font-bold">Stop Losing Hours to Unplanned Downtime</h2>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            When a bearing, sensor, belt, motor, or valve fails, nearby dealers often have it in stock—but
            phone calls and fragmented transport delay restarts for hours.
          </p>
        </div>
        <div className="bg-blue-50/70 p-7 rounded-2xl border border-slate-200 shadow-[4px_4px_0px_0px_rgba(29,78,216,0.18)]">
          <div className="text-xs font-bold uppercase tracking-wider text-blue-700 mb-2">The UdyogMitra Platform</div>
          <h2 className="text-2xl font-bold">Discovery + Quotes + Route-Matched Logistics</h2>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            Built on React, Express, and Supabase PostgreSQL with Row Level Security, PostGIS discovery,
            and OTP-verified local driver delivery.
          </p>
        </div>
      </section>

      <section id="how-it-works" className="py-12 px-4 sm:px-6 max-w-7xl mx-auto">
        <h2 className="text-2xl font-bold text-center mb-8">How It Works</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {[
            ['01', 'Search Component', 'Query by MPN, brand, or category'],
            ['02', 'Discover Suppliers', 'View verified nearby stock & freshness'],
            ['03', 'Compare Quotes', 'Evaluate price & readiness time'],
            ['04', 'Select Supplier', 'Atomic stock reservation on order'],
            ['05', 'Match Driver', 'Route-compatible local partner accepts'],
            ['06', 'Confirm Receipt', 'OTP-verified pickup & factory drop-off'],
          ].map(([step, title, desc]) => (
            <div key={step} className="bg-white p-6 rounded-2xl border border-slate-200 shadow-[4px_4px_0px_0px_rgba(29,78,216,0.16)]">
              <div className="font-mono text-xs font-bold text-blue-700">STEP {step}</div>
              <h3 className="font-bold text-slate-900 mt-1">{title}</h3>
              <p className="text-sm text-slate-600 mt-1">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="py-16 px-4 sm:px-6 max-w-7xl mx-auto grid lg:grid-cols-3 gap-6">
        {[
          { id: 'factories', icon: <Factory className="w-7 h-7 text-blue-700" />, title: 'For Factories', points: ['Nearby verified stock search', 'Urgent RFQ broadcasts', 'Quote comparison & tracking'], link: '/register?role=factory', cta: 'Register Factory' },
          { id: 'suppliers', icon: <Package className="w-7 h-7 text-blue-700" />, title: 'For Suppliers', points: ['Freshness-tracked inventory', 'Real-time urgent requests', 'Zero-fleet local fulfilment'], link: '/register?role=supplier', cta: 'Become a Supplier' },
          { id: 'drivers', icon: <Truck className="w-7 h-7 text-blue-700" />, title: 'For Drivers', points: ['Publish intended routes', 'Low-detour paid offers', 'OTP-verified earnings ledger'], link: '/register?role=driver', cta: 'Join as Driver' },
        ].map((card) => (
          <div id={card.id} key={card.id} className="bg-white p-7 rounded-2xl border border-slate-200 shadow-[4px_4px_0px_0px_rgba(29,78,216,0.18)] flex flex-col justify-between">
            <div>
              {card.icon}
              <h3 className="text-xl font-bold mt-4">{card.title}</h3>
              <ul className="mt-3 space-y-2 text-sm text-slate-600">
                {card.points.map((pt) => (
                  <li key={pt} className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    {pt}
                  </li>
                ))}
              </ul>
            </div>
            <Link to={card.link} className="mt-6 inline-flex items-center gap-1.5 text-sm font-bold text-blue-700 hover:underline">
              {card.cta} <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        ))}
      </section>

      <section className="py-10 px-4 sm:px-6 max-w-7xl mx-auto grid sm:grid-cols-5 gap-4 text-center">
        {[
          [<Search className="w-5 h-5 mx-auto text-blue-700" />, 'Faster Discovery'],
          [<MapPin className="w-5 h-5 mx-auto text-blue-700" />, 'Local Connectivity'],
          [<Truck className="w-5 h-5 mx-auto text-blue-700" />, 'Route-Based Delivery'],
          [<ShieldCheck className="w-5 h-5 mx-auto text-blue-700" />, 'Transparent Quotes'],
          [<Clock className="w-5 h-5 mx-auto text-blue-700" />, 'Order Tracking'],
        ].map(([icon, label], idx) => (
          <div key={idx} className="bg-white p-4 rounded-2xl border border-slate-200">
            {icon}
            <div className="mt-2 text-xs font-bold text-slate-800">{label}</div>
          </div>
        ))}
      </section>

      <footer className="bg-slate-900 text-slate-300 py-10 px-4 sm:px-6 mt-12">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            <div className="font-bold text-white">UdyogMitra (उद्योगमित्र)</div>
            <div className="text-xs text-slate-400">Your Industrial Supply &amp; Logistics Partner</div>
          </div>
          <Link to="/register" className="px-5 py-2.5 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold">
            Get Started
          </Link>
        </div>
      </footer>
    </div>
  );
};
