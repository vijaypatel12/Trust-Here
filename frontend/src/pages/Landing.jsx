import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck,
  ScanSearch,
  FileUp,
  Users,
  AlertTriangle,
  Building2,
  BrainCircuit,
  Lock,
  Eye,
  KeyRound,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import VerificationVisual from '../components/landing/VerificationVisual';
import { prefersReducedMotion } from '../components/landing/motion';
import '../components/landing/landing.css';

/* ═══════════════════════════════════════════════════
   MOTION HELPERS
   ═══════════════════════════════════════════════════ */

/**
 * Adds `is-in` to every `[data-reveal]` element the first time it scrolls
 * into view. The CSS in landing.css does the actual transition.
 */
function useReveal() {
  useEffect(() => {
    const els = document.querySelectorAll('[data-reveal]');
    if (!('IntersectionObserver' in window)) {
      els.forEach((el) => el.classList.add('is-in'));
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-in');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.15, rootMargin: '0px 0px -40px 0px' },
    );
    els.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);
}

/** Number that counts up from zero the first time it becomes visible. */
function CountUp({ to, decimals = 0, suffix = '', duration = 1600 }) {
  const ref = useRef(null);
  const [value, setValue] = useState(() => (prefersReducedMotion() ? to : 0));

  useEffect(() => {
    if (prefersReducedMotion() || !('IntersectionObserver' in window)) {
      return undefined;
    }
    let frame = 0;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        const start = performance.now();
        const tick = (now) => {
          const progress = Math.min(1, (now - start) / duration);
          const eased = 1 - (1 - progress) ** 3;
          setValue(to * eased);
          if (progress < 1) frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
      },
      { threshold: 0.4 },
    );
    observer.observe(ref.current);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [to, duration]);

  return (
    <span ref={ref} className="tabular-nums">
      {value.toLocaleString('en-US', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      })}
      {suffix}
    </span>
  );
}

function scrollToId(e, selector) {
  e.preventDefault();
  document.querySelector(selector)?.scrollIntoView({ behavior: 'smooth' });
}

/** Eyebrow + serif heading + lead paragraph used at the top of each section. */
function SectionHeading({ eyebrow, title, lead, align = 'left', dark = false }) {
  const centered = align === 'center';
  return (
    <div
      data-reveal
      className={centered ? 'mx-auto max-w-2xl text-center' : 'max-w-2xl'}
    >
      <span className={`lp-eyebrow ${dark ? 'text-(--lp-gold)' : 'text-(--lp-brass)'}`}>
        {eyebrow}
      </span>
      <h2
        className={`lp-display mt-5 text-4xl leading-[1.08] font-medium sm:text-5xl ${
          dark ? 'text-white' : 'text-(--lp-ink)'
        }`}
      >
        {title}
      </h2>
      {lead && (
        <p
          className={`mt-5 text-lg leading-relaxed ${
            dark ? 'text-white/70' : 'text-(--lp-muted)'
          }`}
        >
          {lead}
        </p>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════
   HERO — animated offer-letter verification
   ═══════════════════════════════════════════════════ */
const heroStats = [
  { to: 10000, suffix: '+', label: 'offers verified' },
  { to: 500, suffix: '+', label: 'companies on record' },
  { to: 99.7, decimals: 1, suffix: '%', label: 'detection accuracy' },
];

function HeroSection() {
  return (
    <section id="home" className="lp-hero relative overflow-hidden">
      <div className="relative mx-auto grid min-h-screen max-w-7xl items-center gap-16 px-4 pb-20 pt-32 sm:px-6 lg:grid-cols-12 lg:gap-10 lg:px-8 lg:pt-28">
        {/* Copy */}
        <div className="lg:col-span-7">
          <span className="lp-eyebrow lp-fade-up text-(--lp-gold)">
            Offer letter verification
          </span>

          <h1 className="lp-display mt-7 text-[2.6rem] leading-[1.04] font-medium text-white sm:text-6xl lg:text-[4.25rem] xl:text-[4.75rem]">
            <span className="-mb-[0.14em] block overflow-hidden pb-[0.14em]">
              <span className="lp-rise" style={{ '--d': '120ms' }}>
                Trust every offer.
              </span>
            </span>
            <span className="-mb-[0.14em] block overflow-hidden pb-[0.14em] text-(--lp-gold) italic">
              <span className="lp-rise" style={{ '--d': '260ms' }}>
                Verify every
              </span>
            </span>
            <span className="block overflow-hidden pb-[0.14em] text-(--lp-gold) italic">
              <span className="lp-rise" style={{ '--d': '400ms' }}>
                opportunity.
              </span>
            </span>
          </h1>

          <p
            className="lp-fade-up mt-7 max-w-xl text-lg leading-relaxed text-white/75 sm:text-xl"
            style={{ '--d': '650ms' }}
          >
            OfferTrust checks an offer letter against the company that issued
            it, so candidates and employers can tell a genuine offer from a
            forged one before anyone signs.
          </p>

          <div
            className="lp-fade-up mt-10 flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-8"
            style={{ '--d': '800ms' }}
          >
            <Link
              to="/register"
              className="group inline-flex items-center justify-center gap-2.5 rounded-md bg-(--lp-paper) px-7 py-4 text-base font-semibold text-(--lp-ink) transition-all duration-300 hover:-translate-y-0.5 hover:bg-white hover:shadow-[0_16px_32px_-12px_rgb(0_0_0/0.6)]"
            >
              Get started
              <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
            </Link>
            <a
              href="#how-it-works"
              onClick={(e) => scrollToId(e, '#how-it-works')}
              className="lp-link self-start pb-1 text-base font-semibold text-white sm:self-auto"
            >
              See how it works
            </a>
          </div>

          <dl
            className="lp-fade-up mt-14 grid max-w-xl grid-cols-3 gap-6 border-t border-white/15 pt-8"
            style={{ '--d': '950ms' }}
          >
            {heroStats.map(({ label, ...count }) => (
              <div key={label}>
                <dd className="lp-display text-3xl font-medium text-white sm:text-4xl">
                  <CountUp {...count} />
                </dd>
                <dt className="mt-1.5 text-sm text-white/65">{label}</dt>
              </div>
            ))}
          </dl>
        </div>

        {/* Visual */}
        <div className="lp-fade-up lg:col-span-5" style={{ '--d': '500ms' }}>
          <VerificationVisual />
        </div>
      </div>
    </section>
  );
}

/* ═══════════════════════════════════════════════════
   DASHBOARD PREVIEW — readable chart
   ═══════════════════════════════════════════════════ */
const monthly = [
  { month: 'Dec', year: 2025, value: 612 },
  { month: 'Jan', year: 2026, value: 655 },
  { month: 'Feb', year: 2026, value: 701 },
  { month: 'Mar', year: 2026, value: 688 },
  { month: 'Apr', year: 2026, value: 742 },
  { month: 'May', year: 2026, value: 790 },
  { month: 'Jun', year: 2026, value: 765 },
  { month: 'Jul', year: 2026, value: 838 },
  { month: 'Aug', year: 2026, value: 871 },
  { month: 'Sep', year: 2026, value: 905 },
  { month: 'Oct', year: 2026, value: 962 },
  { month: 'Nov', year: 2026, value: 1043 },
];
const Y_MAX = 1200;
const Y_TICKS = [0, 300, 600, 900, 1200];

const outcomes = [
  { label: 'Verified', value: 1043, icon: CheckCircle2, tone: 'text-emerald-700' },
  { label: 'Flagged as fraudulent', value: 74, icon: AlertTriangle, tone: 'text-red-700' },
  { label: 'Awaiting review', value: 28, icon: Clock, tone: 'text-amber-700' },
];
const OUTCOME_TOTAL = outcomes.reduce((sum, o) => sum + o.value, 0);

const fmt = (n) => n.toLocaleString('en-US');

function MonthlyChart() {
  const [active, setActive] = useState(null);
  const last = monthly.length - 1;

  return (
    <figure data-reveal className="m-0">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="lp-display text-xl font-medium text-(--lp-ink)">
          Offers verified per month
        </span>
        <span className="text-sm text-(--lp-muted)">Dec 2025 – Nov 2026</span>
      </figcaption>

      <div className="mt-6 flex gap-3" aria-hidden="true">
        {/* Y axis */}
        <div className="relative h-60 w-9 shrink-0 text-right text-xs text-(--lp-muted) tabular-nums">
          {Y_TICKS.map((t) => (
            <span
              key={t}
              className="absolute right-0 translate-y-1/2"
              style={{ bottom: `${(t / Y_MAX) * 100}%` }}
            >
              {fmt(t)}
            </span>
          ))}
        </div>

        <div className="min-w-0 flex-1">
          {/* Plot */}
          <div className="relative h-60">
            {Y_TICKS.map((t) => (
              <span
                key={t}
                className={`absolute inset-x-0 h-px ${t === 0 ? 'bg-gray-400' : 'bg-gray-200'}`}
                style={{ bottom: `${(t / Y_MAX) * 100}%` }}
              />
            ))}

            <div
              className="absolute inset-0 flex items-end gap-1 sm:gap-2"
              onMouseLeave={() => setActive(null)}
            >
              {monthly.map((d, i) => {
                const height = (d.value / Y_MAX) * 100;
                const isActive = active === i;
                const tipAlign =
                  i < 2 ? 'left-0' : i > last - 2 ? 'right-0' : 'left-1/2 -translate-x-1/2';
                return (
                  <div
                    key={d.month}
                    className="relative h-full flex-1"
                    onMouseEnter={() => setActive(i)}
                  >
                    <div
                      className={`lp-bar absolute inset-x-0 bottom-0 mx-auto max-w-10 rounded-t ${
                        isActive ? 'bg-(--lp-ink)' : 'bg-(--lp-navy)'
                      }`}
                      style={{ height: `${height}%`, '--d': `${i * 55}ms` }}
                    />

                    {/* Direct label on the latest month only */}
                    {i === last && !isActive && (
                      <span
                        className="absolute right-0 mb-1.5 text-xs font-semibold text-(--lp-ink) tabular-nums sm:left-1/2 sm:right-auto sm:-translate-x-1/2"
                        style={{ bottom: `${height}%` }}
                      >
                        {fmt(d.value)}
                      </span>
                    )}

                    {isActive && (
                      <div
                        className={`pointer-events-none absolute z-10 mb-2 rounded-md bg-(--lp-ink) px-3 py-2 text-left whitespace-nowrap shadow-lg ${tipAlign}`}
                        style={{ bottom: `${height}%` }}
                      >
                        <p className="text-xs text-white/70">
                          {d.month} {d.year}
                        </p>
                        <p className="text-sm font-semibold text-white tabular-nums">
                          {fmt(d.value)} verified
                        </p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* X axis */}
          <div className="mt-2 flex h-4 gap-1 text-xs text-(--lp-muted) sm:gap-2">
            {monthly.map((d, i) => (
              <span key={d.month} className="relative min-w-0 flex-1">
                <span
                  className={`absolute left-1/2 -translate-x-1/2 ${
                    i % 2 === 0 ? 'hidden sm:inline' : ''
                  } ${active === i ? 'font-semibold text-(--lp-ink)' : ''}`}
                >
                  {d.month}
                </span>
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Same data for screen readers */}
      <div className="sr-only">
      <table>
        <caption>Offers verified per month, December 2025 to November 2026</caption>
        <thead>
          <tr>
            <th scope="col">Month</th>
            <th scope="col">Offers verified</th>
          </tr>
        </thead>
        <tbody>
          {monthly.map((d) => (
            <tr key={d.month}>
              <th scope="row">
                {d.month} {d.year}
              </th>
              <td>{d.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </figure>
  );
}

function OutcomeBreakdown() {
  return (
    <div data-reveal style={{ '--d': '150ms' }}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="lp-display text-xl font-medium text-(--lp-ink)">
          Outcome of checks
        </span>
        <span className="text-sm text-(--lp-muted)">Nov 2026</span>
      </div>

      <ul className="mt-6 space-y-6">
        {outcomes.map(({ label, value, icon: Icon, tone }, i) => {
          const share = (value / OUTCOME_TOTAL) * 100;
          return (
            <li key={label}>
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="flex items-center gap-2 font-medium text-(--lp-text)">
                  <Icon className={`h-4 w-4 ${tone}`} />
                  {label}
                </span>
                <span className="text-(--lp-text) tabular-nums">
                  <span className="font-semibold">{fmt(value)}</span>
                  <span className="text-(--lp-muted)"> &middot; {share.toFixed(1)}%</span>
                </span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-gray-100">
                <div
                  className="lp-meter h-full rounded-full bg-(--lp-navy)"
                  style={{ width: `${Math.max(share, 1.5)}%`, '--d': `${300 + i * 120}ms` }}
                />
              </div>
            </li>
          );
        })}
      </ul>

      <p className="mt-6 border-t border-(--lp-line) pt-4 text-sm text-(--lp-muted)">
        {fmt(OUTCOME_TOTAL)} offer letters checked in total.
      </p>
    </div>
  );
}

const tiles = [
  { label: 'Verified this month', to: 1043, note: 'Up 8.4% on October' },
  { label: 'Awaiting review', to: 28, note: 'Median wait 3 hours' },
  { label: 'Average trust score', to: 94.6, decimals: 1, note: 'Out of 100' },
];

function PreviewSection() {
  return (
    <section className="bg-(--lp-paper) py-24 sm:py-32">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow="The dashboard"
          title="Every verification, in plain view."
          lead="One screen shows what was checked, what passed and what needs a second look. No digging through inboxes or spreadsheets."
        />

        <div className="mt-14 rounded-md border border-(--lp-line) bg-white shadow-[0_30px_60px_-30px_rgb(12_27_46/0.25)]">
          <div className="flex items-center justify-between border-b border-(--lp-line) px-6 py-4 sm:px-8">
            <p className="text-sm font-semibold text-(--lp-ink)">Verification overview</p>
            <p className="text-xs tracking-wide text-(--lp-muted) uppercase">Sample data</p>
          </div>

          {/* Stat tiles */}
          <dl data-reveal className="grid divide-y divide-(--lp-line) border-b border-(--lp-line) sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            {tiles.map(({ label, note, ...count }) => (
              <div key={label} className="px-6 py-6 sm:px-8">
                <dt className="text-sm font-medium text-(--lp-muted)">{label}</dt>
                <dd className="lp-display mt-2 text-4xl font-medium text-(--lp-ink)">
                  <CountUp {...count} duration={1400} />
                </dd>
                <dd className="mt-1 text-sm text-(--lp-muted)">{note}</dd>
              </div>
            ))}
          </dl>

          {/* Charts */}
          <div className="grid gap-12 px-6 py-8 sm:px-8 lg:grid-cols-5 lg:gap-14">
            <div className="lg:col-span-3">
              <MonthlyChart />
            </div>
            <div className="lg:col-span-2 lg:border-l lg:border-(--lp-line) lg:pl-14">
              <OutcomeBreakdown />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ═══════════════════════════════════════════════════
   PROBLEM SECTION
   ═══════════════════════════════════════════════════ */
const problems = [
  {
    title: 'Fake offer letters',
    description:
      'Letters with forged company details deceive thousands of candidates every year, at real financial and emotional cost.',
  },
  {
    title: 'Duplicate documents',
    description:
      'Cloned and reused offer documents circulate widely, and a copy is hard to tell from the original by eye.',
  },
  {
    title: 'Recruitment fraud',
    description:
      'Impostors pose as real companies, run fake interview pipelines and extract personal data or upfront fees from applicants.',
  },
  {
    title: 'Compensation opacity',
    description:
      'Without a consent-based way to confirm salary details, a candidate cannot tell whether an offer is competitive or even legitimate.',
  },
];

function ProblemSection() {
  return (
    <section className="bg-white py-24 sm:py-32">
      <div className="mx-auto grid max-w-7xl gap-14 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
        <div className="lg:col-span-5">
          <div className="lg:sticky lg:top-28">
            <SectionHeading
              eyebrow="The problem"
              title={
                <>
                  Job offer fraud is <em>growing</em>, and hard to spot.
                </>
              }
              lead="A convincing letterhead takes minutes to copy. Candidates and hiring teams have had no reliable way to check one."
            />
          </div>
        </div>

        <ol className="border-t border-(--lp-line) lg:col-span-7">
          {problems.map(({ title, description }, i) => (
            <li
              key={title}
              data-reveal
              style={{ '--d': `${i * 90}ms` }}
              className="group flex gap-6 border-b border-(--lp-line) py-8 sm:gap-10"
            >
              <span className="lp-display w-10 shrink-0 text-2xl text-(--lp-brass) italic">
                {String(i + 1).padStart(2, '0')}
              </span>
              <div className="transition-transform duration-300 group-hover:translate-x-1.5">
                <h3 className="lp-display text-2xl font-medium text-(--lp-ink)">{title}</h3>
                <p className="mt-2 max-w-xl leading-relaxed text-(--lp-muted)">{description}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ═══════════════════════════════════════════════════
   FEATURES SECTION
   ═══════════════════════════════════════════════════ */
const features = [
  {
    icon: BrainCircuit,
    title: 'Offer verification',
    description:
      'Document structure, metadata and issuer details are analysed against company records to catch forged letters in seconds.',
  },
  {
    icon: ScanSearch,
    title: 'Duplicate detection',
    description:
      'Each letter is fingerprinted, so a cloned or reused document is recognised wherever it turns up.',
  },
  {
    icon: FileUp,
    title: 'Secure document upload',
    description:
      'Uploads are encrypted in transit and at rest, during verification and after it.',
  },
  {
    icon: Users,
    title: 'Consent-based salary sharing',
    description:
      'Compensation details are shared only with explicit consent, which either side can withdraw.',
  },
  {
    icon: AlertTriangle,
    title: 'Fraud reporting',
    description:
      'Reports from candidates and employers feed a shared record that sharpens detection over time.',
  },
  {
    icon: Building2,
    title: 'Verified company profiles',
    description:
      'Companies are validated before they earn a Verified mark, so candidates know who is behind an offer.',
  },
];

function FeaturesSection() {
  return (
    <section id="features" className="bg-(--lp-paper) py-24 sm:py-32">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow="Features"
          title="Everything needed to stay protected."
          lead="Tools to verify an offer, detect a forgery and keep sensitive documents private."
        />

        <div className="mt-14 grid border-l border-t border-(--lp-line) sm:grid-cols-2 lg:grid-cols-3">
          {features.map(({ icon: Icon, title, description }, i) => (
            <div
              key={title}
              data-reveal
              style={{ '--d': `${(i % 3) * 90}ms` }}
              className="group relative border-b border-r border-(--lp-line) bg-(--lp-paper) p-8 transition-colors duration-300 hover:bg-white sm:p-10"
            >
              <span className="absolute inset-x-0 top-0 h-0.5 origin-left scale-x-0 bg-(--lp-brass) transition-transform duration-500 group-hover:scale-x-100" />
              <Icon className="h-6 w-6 text-(--lp-navy)" strokeWidth={1.5} />
              <h3 className="lp-display mt-6 text-2xl font-medium text-(--lp-ink)">{title}</h3>
              <p className="mt-3 leading-relaxed text-(--lp-muted)">{description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ═══════════════════════════════════════════════════
   HOW IT WORKS SECTION
   ═══════════════════════════════════════════════════ */
const steps = [
  {
    title: 'Upload',
    description:
      'Send the offer letter through the encrypted portal as a PDF, image or document file.',
  },
  {
    title: 'Analyse',
    description:
      'The letter is scanned for structural anomalies, metadata inconsistencies and known fraud patterns.',
  },
  {
    title: 'Verify',
    description:
      'Its details are cross-checked against the verified profile of the company that issued it.',
  },
  {
    title: 'Trust',
    description:
      'You receive a trust score and a verification certificate, and can proceed with confidence.',
  },
];

function HowItWorksSection() {
  return (
    <section id="how-it-works" className="bg-white py-24 sm:py-32">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow="How it works"
          title="Four steps from upload to trust."
          lead="The process is the same for every letter, whoever sent it."
        />

        <div data-reveal className="relative mt-16">
          {/* Line that draws across as the section enters */}
          <span className="lp-draw absolute inset-x-0 top-0 hidden h-px bg-(--lp-brass) lg:block" />

          <ol className="grid gap-12 sm:grid-cols-2 lg:grid-cols-4 lg:gap-10">
            {steps.map(({ title, description }, i) => (
              <li
                key={title}
                data-reveal
                style={{ '--d': `${200 + i * 160}ms` }}
                className="relative lg:pt-10"
              >
                <span className="absolute -top-1 left-0 hidden h-2 w-2 rounded-full bg-(--lp-brass) lg:block" />
                <span className="lp-display text-6xl leading-none text-(--lp-brass) italic">
                  {i + 1}
                </span>
                <h3 className="lp-display mt-4 text-2xl font-medium text-(--lp-ink)">{title}</h3>
                <p className="mt-2 leading-relaxed text-(--lp-muted)">{description}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

/* ═══════════════════════════════════════════════════
   SECURITY SECTION
   ═══════════════════════════════════════════════════ */
const securityPoints = [
  {
    icon: Lock,
    title: 'End-to-end encryption',
    description:
      'Documents are encrypted at rest with AES-256 and in transit with TLS 1.3.',
  },
  {
    icon: Eye,
    title: 'Privacy by design',
    description:
      'We follow GDPR and data-minimisation principles: only what is needed is collected, and it is purged on your schedule.',
  },
  {
    icon: KeyRound,
    title: 'Consent-based access',
    description:
      'Nobody sees a document without your explicit permission, and you can revoke access at any time.',
  },
];

const securityStatus = [
  { label: 'Encryption', status: 'AES-256 active' },
  { label: 'Data residency', status: 'India / EU' },
  { label: 'Compliance', status: 'GDPR ready' },
  { label: 'Last audit', status: 'Nov 2026' },
];

function SecuritySection() {
  return (
    <section id="security" className="bg-(--lp-paper) py-24 sm:py-32">
      <div className="mx-auto grid max-w-7xl items-center gap-16 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
        {/* Status panel */}
        <div data-reveal className="order-last lg:order-first">
          <div className="mx-auto max-w-md rounded-md border border-(--lp-line) bg-white p-8 shadow-[0_30px_60px_-30px_rgb(12_27_46/0.25)]">
            <div className="flex items-center gap-4 border-b border-(--lp-line) pb-6">
              <div className="flex h-12 w-12 items-center justify-center rounded-md bg-(--lp-ink)">
                <ShieldCheck className="h-6 w-6 text-(--lp-gold)" strokeWidth={1.5} />
              </div>
              <div>
                <p className="lp-display text-xl font-medium text-(--lp-ink)">Security status</p>
                <p className="text-sm text-(--lp-muted)">All systems operational</p>
              </div>
            </div>
            <ul>
              {securityStatus.map(({ label, status }, i) => (
                <li
                  key={label}
                  data-reveal
                  style={{ '--d': `${200 + i * 110}ms` }}
                  className="flex items-center justify-between border-b border-(--lp-line) py-4 last:border-b-0 last:pb-0"
                >
                  <span className="text-sm text-(--lp-muted)">{label}</span>
                  <span className="flex items-center gap-2 text-sm font-semibold text-(--lp-ink)">
                    <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                    {status}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Copy */}
        <div>
          <SectionHeading
            eyebrow="Security & privacy"
            title={
              <>
                Your data is <em>non-negotiable</em>.
              </>
            }
            lead="Security was designed in from the start, not added afterwards."
          />

          <ul className="mt-10 space-y-8">
            {securityPoints.map(({ icon: Icon, title, description }, i) => (
              <li
                key={title}
                data-reveal
                style={{ '--d': `${i * 110}ms` }}
                className="flex gap-5"
              >
                <Icon className="mt-1 h-5 w-5 shrink-0 text-(--lp-brass)" strokeWidth={1.75} />
                <div>
                  <h3 className="lp-display text-xl font-medium text-(--lp-ink)">{title}</h3>
                  <p className="mt-1.5 leading-relaxed text-(--lp-muted)">{description}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

/* ═══════════════════════════════════════════════════
   CTA SECTION
   ═══════════════════════════════════════════════════ */
function CTASection() {
  return (
    <section className="lp-hero py-24 sm:py-32">
      <div data-reveal className="mx-auto max-w-3xl px-4 text-center sm:px-6 lg:px-8">
        <h2 className="lp-display text-4xl leading-[1.08] font-medium text-white sm:text-5xl lg:text-6xl">
          Ready to verify with <em className="text-(--lp-gold)">confidence</em>?
        </h2>
        <p className="mx-auto mt-6 max-w-xl text-lg leading-relaxed text-white/75">
          Join the candidates and organisations who rely on OfferTrust to keep
          their hiring honest.
        </p>
        <div className="mt-10 flex flex-col items-center justify-center gap-5 sm:flex-row sm:gap-8">
          <Link
            to="/register"
            className="group inline-flex items-center justify-center gap-2.5 rounded-md bg-(--lp-paper) px-7 py-4 text-base font-semibold text-(--lp-ink) transition-all duration-300 hover:-translate-y-0.5 hover:bg-white hover:shadow-[0_16px_32px_-12px_rgb(0_0_0/0.6)]"
          >
            Get started free
            <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
          </Link>
          <a
            href="#features"
            onClick={(e) => scrollToId(e, '#features')}
            className="lp-link inline-flex items-center gap-1.5 pb-1 text-base font-semibold text-white"
          >
            Explore the features
            <ArrowUpRight className="h-4 w-4" />
          </a>
        </div>
      </div>
    </section>
  );
}

/* ═══════════════════════════════════════════════════
   LANDING PAGE (ASSEMBLY)
   ═══════════════════════════════════════════════════ */
export default function Landing() {
  useReveal();

  return (
    <div className="lp">
      <HeroSection />
      <PreviewSection />
      <ProblemSection />
      <FeaturesSection />
      <HowItWorksSection />
      <SecuritySection />
      <CTASection />
    </div>
  );
}
