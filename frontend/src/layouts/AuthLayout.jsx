import { Outlet, Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import VerificationVisual from '../components/landing/VerificationVisual';
import '../components/landing/landing.css';

const CURRENT_YEAR = new Date().getFullYear();

const BRAND_STATS = Object.freeze([
  { value: '10,000+', label: 'offers verified' },
  { value: '500+', label: 'companies on record' },
  { value: '99.7%', label: 'detection accuracy' },
]);

/**
 * Split-screen layout for guest pages (login, register): a branding panel on
 * large screens beside the routed form.
 * @returns {import('react').JSX.Element} Layout wrapping the matched child route.
 */
export default function AuthLayout() {
  return (
    <div className="flex min-h-screen">
      {/* ── Left branding panel ── */}
      <div className="lp lp-hero relative hidden w-1/2 flex-col justify-between overflow-hidden p-12 lg:flex">
        {/* Logo */}
        <Link to="/" className="lp-fade-up flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-md bg-white/10">
            <ShieldCheck className="h-5 w-5 text-(--lp-gold)" strokeWidth={1.75} />
          </div>
          <span className="lp-display text-2xl font-medium text-white">
            Offer<em className="text-(--lp-gold)">Trust</em>
          </span>
        </Link>

        {/* Hero copy */}
        <div className="py-6">
          <h1 className="lp-display text-4xl leading-[1.06] font-medium text-white xl:text-5xl">
            <span className="-mb-[0.14em] block overflow-hidden pb-[0.14em]">
              <span className="lp-rise" style={{ '--d': '120ms' }}>
                Verify every offer.
              </span>
            </span>
            <span className="block overflow-hidden pb-[0.14em] text-(--lp-gold) italic">
              <span className="lp-rise" style={{ '--d': '260ms' }}>
                Protect every career.
              </span>
            </span>
          </h1>
          <p
            className="lp-fade-up mt-5 max-w-md text-lg leading-relaxed text-white/75"
            style={{ '--d': '450ms' }}
          >
            Candidates and employers use OfferTrust to tell a genuine offer
            letter from a forged one.
          </p>

          {/* Verification animation — only where the panel is tall enough */}
          <div
            className="lp-fade-up mt-9 hidden max-w-sm [@media(min-height:860px)]:block"
            style={{ '--d': '600ms', zoom: 0.72 }}
          >
            <VerificationVisual compact />
          </div>

          {/* Stats row — shown instead on shorter screens */}
          <dl
            className="lp-fade-up mt-10 flex gap-10 border-t border-white/15 pt-8 [@media(min-height:860px)]:hidden"
            style={{ '--d': '600ms' }}
          >
            {BRAND_STATS.map((stat) => (
              <div key={stat.label}>
                <dd className="lp-display text-3xl font-medium text-white">{stat.value}</dd>
                <dt className="mt-1 text-sm text-white/65">{stat.label}</dt>
              </div>
            ))}
          </dl>
        </div>

        {/* Footer */}
        <p className="text-sm text-white/55">
          &copy; {CURRENT_YEAR} OfferTrust. All rights reserved.
        </p>
      </div>

      {/* ── Right form panel ── */}
      <div className="flex flex-1 items-center justify-center bg-accent-50 px-4 py-12 sm:px-8">
        <div className="lp-fade-up w-full max-w-md" style={{ '--d': '150ms' }}>
          {/* Mobile logo */}
          <Link to="/" className="mb-8 flex items-center gap-3 lg:hidden">
            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-navy-900">
              <ShieldCheck className="h-5 w-5 text-accent-300" strokeWidth={1.75} />
            </div>
            <span className="font-display text-2xl font-medium text-navy-900">
              Offer<em className="text-accent-600">Trust</em>
            </span>
          </Link>

          <Outlet />
        </div>
      </div>
    </div>
  );
}
