import { Outlet, Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';

const CURRENT_YEAR = new Date().getFullYear();

export default function AuthLayout() {
  return (
    <div className="flex min-h-screen">
      {/* ── Left branding panel ── */}
      <div className="hidden w-1/2 flex-col justify-between gradient-hero p-12 lg:flex">
        {/* Logo */}
        <Link to="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15">
            <ShieldCheck className="h-5 w-5 text-accent-400" />
          </div>
          <span className="text-xl font-bold tracking-tight text-white">
            Offer<span className="text-accent-400">Trust</span>
          </span>
        </Link>

        {/* Hero copy */}
        <div className="max-w-md">
          <h1 className="text-4xl font-extrabold leading-tight tracking-tight text-white">
            Verify Every Offer.{' '}
            <span className="bg-gradient-to-r from-accent-300 to-accent-500 bg-clip-text text-transparent">
              Protect Every Career.
            </span>
          </h1>
          <p className="mt-4 text-lg leading-relaxed text-white/50">
            Join thousands of candidates and organizations using AI to fight
            recruitment fraud.
          </p>

          {/* Stats row */}
          <div className="mt-10 flex gap-8">
            {[
              { value: '10K+', label: 'Offers Verified' },
              { value: '500+', label: 'Companies' },
              { value: '99.7%', label: 'Accuracy' },
            ].map((s) => (
              <div key={s.label}>
                <p className="text-2xl font-bold text-white">{s.value}</p>
                <p className="text-sm text-white/40">{s.label}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Footer */}
        <p className="text-sm text-white/30">
          &copy; {CURRENT_YEAR} OfferTrust. All rights reserved.
        </p>
      </div>

      {/* ── Right form panel ── */}
      <div className="flex flex-1 items-center justify-center bg-gray-50 px-4 py-12 sm:px-8">
        {/* Mobile logo */}
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-navy-700">
              <ShieldCheck className="h-5 w-5 text-white" />
            </div>
            <span className="text-xl font-bold tracking-tight text-navy-900">
              Offer<span className="text-navy-600">Trust</span>
            </span>
          </div>

          <Outlet />
        </div>
      </div>
    </div>
  );
}
