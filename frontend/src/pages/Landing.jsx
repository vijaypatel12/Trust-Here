import { Link } from 'react-router-dom';
import useScrollAnimate from '../hooks/useScrollAnimate';
import {
  ShieldCheck,
  ScanSearch,
  FileUp,
  Users,
  AlertTriangle,
  Building2,
  Upload,
  BrainCircuit,
  BadgeCheck,
  Handshake,
  Lock,
  Eye,
  KeyRound,
  ArrowRight,
  ChevronRight,
  FileWarning,
  Copy,
  UserX,
  DollarSign,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';

/* ═══════════════════════════════════════════════════
   HERO SECTION
   ═══════════════════════════════════════════════════ */
function HeroSection() {
  return (
    <section
      id="home"
      className="relative min-h-screen overflow-hidden gradient-hero"
    >
      {/* Decorative elements */}
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -left-40 -top-40 h-[600px] w-[600px] rounded-full bg-accent-500/5 blur-3xl" />
        <div className="absolute -bottom-60 -right-40 h-[500px] w-[500px] rounded-full bg-navy-500/10 blur-3xl" />
        <div className="absolute left-1/2 top-1/3 h-[400px] w-[400px] -translate-x-1/2 rounded-full bg-accent-400/5 blur-3xl" />
        {/* Grid pattern overlay */}
        <div
          className="absolute inset-0 opacity-[0.03]"
          style={{
            backgroundImage:
              'linear-gradient(rgba(255,255,255,.1) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.1) 1px, transparent 1px)',
            backgroundSize: '60px 60px',
          }}
        />
      </div>

      <div className="relative mx-auto flex min-h-screen max-w-7xl flex-col items-center justify-center px-4 pb-20 pt-32 text-center sm:px-6 lg:px-8">
        {/* Badge */}
        <div className="animate-fade-in-up mb-8 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-white/80 backdrop-blur-sm">
          <Sparkles className="h-4 w-4 text-accent-400" />
          AI-Powered Verification Platform
        </div>

        {/* Heading */}
        <h1 className="animate-fade-in-up animation-delay-100 max-w-4xl text-4xl font-extrabold leading-tight tracking-tight text-white sm:text-5xl md:text-6xl lg:text-7xl">
          Trust Every Offer.{' '}
          <span className="bg-gradient-to-r from-accent-300 to-accent-500 bg-clip-text text-transparent">
            Verify Every Opportunity.
          </span>
        </h1>

        {/* Subtitle */}
        <p className="animate-fade-in-up animation-delay-200 mt-6 max-w-2xl text-lg leading-relaxed text-white/60 sm:text-xl">
          An intelligent recruitment verification platform that protects
          candidates and organizations from fake job offers.
        </p>

        {/* CTA Buttons */}
        <div className="animate-fade-in-up animation-delay-300 mt-10 flex flex-col gap-4 sm:flex-row">
          <Link
            to="/register"
            className="group inline-flex items-center gap-2 rounded-2xl bg-white px-8 py-4 text-sm font-semibold text-navy-900 shadow-xl transition-all hover:-translate-y-0.5 hover:shadow-2xl"
          >
            Get Started
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
          </Link>
          <a
            href="#features"
            onClick={(e) => {
              e.preventDefault();
              document.querySelector('#features')?.scrollIntoView({ behavior: 'smooth' });
            }}
            className="inline-flex items-center gap-2 rounded-2xl border border-white/20 bg-white/5 px-8 py-4 text-sm font-semibold text-white backdrop-blur-sm transition-all hover:-translate-y-0.5 hover:bg-white/10"
          >
            Explore Features
            <ChevronRight className="h-4 w-4" />
          </a>
        </div>

        {/* Dashboard Preview */}
        <div className="animate-fade-in-up animation-delay-500 mt-16 w-full max-w-5xl">
          <div className="rounded-2xl border border-white/10 bg-white/5 p-2 shadow-2xl backdrop-blur-sm">
            <div className="rounded-xl bg-white/[0.97] p-1 shadow-inner">
              {/* Fake browser chrome */}
              <div className="flex items-center gap-2 border-b border-gray-100 px-4 py-3">
                <div className="flex gap-1.5">
                  <span className="h-3 w-3 rounded-full bg-red-400" />
                  <span className="h-3 w-3 rounded-full bg-yellow-400" />
                  <span className="h-3 w-3 rounded-full bg-green-400" />
                </div>
                <div className="mx-auto flex items-center gap-2 rounded-lg bg-gray-100 px-4 py-1.5 text-xs text-gray-400">
                  <Lock className="h-3 w-3" />
                  app.offertrust.com/dashboard
                </div>
              </div>
              {/* Dashboard mockup content */}
              <div className="p-6">
                <div className="grid gap-4 sm:grid-cols-3">
                  {[
                    { label: 'Verified Offers', value: '1,043', pct: '+12%', color: 'bg-success-50 text-success-600' },
                    { label: 'Pending Review', value: '28', pct: '-3%', color: 'bg-warning-50 text-warning-600' },
                    { label: 'Trust Score', value: '94.6%', pct: '+1.4%', color: 'bg-accent-50 text-accent-600' },
                  ].map((s) => (
                    <div key={s.label} className="rounded-xl border border-gray-100 bg-white p-4">
                      <p className="text-xs font-medium text-gray-400">{s.label}</p>
                      <div className="mt-1 flex items-end justify-between">
                        <span className="text-2xl font-bold text-navy-900">{s.value}</span>
                        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${s.color}`}>
                          {s.pct}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
                {/* Fake chart bars */}
                <div className="mt-6 flex items-end gap-2 h-28">
                  {[40, 55, 35, 65, 50, 72, 60, 80, 55, 68, 75, 85].map((h, i) => (
                    <div
                      key={i}
                      className="flex-1 rounded-t-md bg-gradient-to-t from-navy-700 to-navy-500 opacity-80"
                      style={{ height: `${h}%` }}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Social proof */}
        <div className="animate-fade-in-up animation-delay-700 mt-12 flex flex-wrap items-center justify-center gap-6 text-sm text-white/40">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-accent-400" />
            10,000+ Offers Verified
          </span>
          <span className="hidden h-1 w-1 rounded-full bg-white/20 sm:block" />
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-accent-400" />
            500+ Companies Trusted
          </span>
          <span className="hidden h-1 w-1 rounded-full bg-white/20 sm:block" />
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-accent-400" />
            99.7% Detection Accuracy
          </span>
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
    icon: FileWarning,
    title: 'Fake Offer Letters',
    description:
      'Fraudulent offer letters with forged company details deceive thousands of candidates every year, causing financial and emotional damage.',
    color: 'text-danger-500',
    bg: 'bg-danger-50',
  },
  {
    icon: Copy,
    title: 'Duplicate Documents',
    description:
      'Reused or cloned offer documents circulate widely, making it nearly impossible for candidates to tell authentic letters from fakes.',
    color: 'text-warning-500',
    bg: 'bg-warning-50',
  },
  {
    icon: UserX,
    title: 'Recruitment Fraud',
    description:
      'Bad actors impersonate real companies, run fake interview pipelines, and extract personal data or upfront fees from unsuspecting applicants.',
    color: 'text-navy-600',
    bg: 'bg-navy-100',
  },
  {
    icon: DollarSign,
    title: 'Compensation Opacity',
    description:
      "Without a secure, consent-based system for salary verification, candidates can't confirm whether their offer is competitive or legitimate.",
    color: 'text-accent-600',
    bg: 'bg-accent-100',
  },
];

function ProblemSection() {
  return (
    <section className="relative bg-gray-50 py-24 sm:py-32">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="mx-auto max-w-2xl text-center">
          <span className="inline-block rounded-full bg-danger-50 px-4 py-1.5 text-xs font-semibold tracking-wide text-danger-600 uppercase">
            The Problem
          </span>
          <h2 className="mt-4 text-3xl font-bold tracking-tight text-navy-900 sm:text-4xl">
            Job Offer Fraud Is a{' '}
            <span className="text-danger-500">Growing Crisis</span>
          </h2>
          <p className="mt-4 text-lg text-gray-500">
            Every year, millions of candidates fall victim to fake recruitment
            schemes. The current system lacks the tools to fight back.
          </p>
        </div>

        {/* Cards */}
        <div className="mt-16 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {problems.map(({ icon: Icon, title, description, color, bg }, idx) => (
            <div
              key={title}
              className="scroll-animate group rounded-2xl border border-gray-200 bg-white p-6 shadow-card transition-all duration-300 hover:-translate-y-1 hover:shadow-card-hover"
              style={{ animationDelay: `${idx * 100}ms` }}
            >
              <div className={`mb-4 inline-flex rounded-xl p-3 ${bg}`}>
                <Icon className={`h-6 w-6 ${color}`} />
              </div>
              <h3 className="text-lg font-semibold text-navy-900">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-gray-500">
                {description}
              </p>
            </div>
          ))}
        </div>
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
    title: 'AI Offer Verification',
    description:
      'Machine-learning models analyze document structure, metadata, and company patterns to detect fraudulent offer letters instantly.',
  },
  {
    icon: ScanSearch,
    title: 'Duplicate Detection',
    description:
      'Advanced fingerprinting technology identifies cloned or reused documents across the entire verification database.',
  },
  {
    icon: FileUp,
    title: 'Secure Document Upload',
    description:
      'End-to-end encrypted uploads ensure your sensitive offer documents are protected during and after verification.',
  },
  {
    icon: Users,
    title: 'Consent-Based Salary Sharing',
    description:
      'Candidates and organizations share compensation data transparently with explicit, revocable consent controls.',
  },
  {
    icon: AlertTriangle,
    title: 'Fraud Reporting',
    description:
      'Community-driven fraud reports build a living database that strengthens detection algorithms over time.',
  },
  {
    icon: Building2,
    title: 'Verified Company Profiles',
    description:
      'Companies undergo rigorous validation to earn a Verified badge, giving candidates confidence in every offer.',
  },
];

function FeaturesSection() {
  return (
    <section id="features" className="relative bg-white py-24 sm:py-32">
      {/* Subtle background accent */}
      <div className="pointer-events-none absolute right-0 top-0 h-96 w-96 rounded-full bg-navy-50 blur-3xl" />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="mx-auto max-w-2xl text-center">
          <span className="inline-block rounded-full bg-navy-100 px-4 py-1.5 text-xs font-semibold tracking-wide text-navy-700 uppercase">
            Features
          </span>
          <h2 className="mt-4 text-3xl font-bold tracking-tight text-navy-900 sm:text-4xl">
            Everything You Need to{' '}
            <span className="bg-gradient-to-r from-navy-700 to-accent-500 bg-clip-text text-transparent">
              Stay Protected
            </span>
          </h2>
          <p className="mt-4 text-lg text-gray-500">
            A comprehensive suite of AI-driven tools designed to verify, detect,
            and prevent job offer fraud.
          </p>
        </div>

        {/* Feature grid */}
        <div className="mt-16 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {features.map(({ icon: Icon, title, description }, idx) => (
            <div
              key={title}
              className="scroll-animate group relative rounded-2xl border border-gray-100 bg-white p-8 transition-all duration-300 hover:-translate-y-1 hover:border-navy-200 hover:shadow-card-hover"
              style={{ animationDelay: `${idx * 80}ms` }}
            >
              {/* Hover glow */}
              <div className="absolute inset-0 rounded-2xl bg-gradient-to-br from-navy-50/50 to-accent-50/50 opacity-0 transition-opacity group-hover:opacity-100" />
              <div className="relative">
                <div className="mb-5 inline-flex rounded-2xl bg-navy-50 p-3.5 transition-colors group-hover:bg-navy-100">
                  <Icon className="h-6 w-6 text-navy-700" />
                </div>
                <h3 className="text-lg font-semibold text-navy-900">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-gray-500">
                  {description}
                </p>
              </div>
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
    num: '01',
    icon: Upload,
    title: 'Upload',
    description:
      'Securely upload your offer letter through our encrypted portal. We support PDF, images, and document files.',
  },
  {
    num: '02',
    icon: BrainCircuit,
    title: 'Analyze',
    description:
      'Our AI engine scans the document for structural anomalies, metadata inconsistencies, and known fraud patterns.',
  },
  {
    num: '03',
    icon: BadgeCheck,
    title: 'Verify',
    description:
      'Cross-reference against verified company profiles and our global database to confirm document authenticity.',
  },
  {
    num: '04',
    icon: Handshake,
    title: 'Trust',
    description:
      'Receive a Trust Score and verification certificate. Move forward with confidence in your opportunity.',
  },
];

function HowItWorksSection() {
  return (
    <section id="how-it-works" className="relative overflow-hidden bg-gray-50 py-24 sm:py-32">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="mx-auto max-w-2xl text-center">
          <span className="inline-block rounded-full bg-accent-100 px-4 py-1.5 text-xs font-semibold tracking-wide text-accent-600 uppercase">
            How It Works
          </span>
          <h2 className="mt-4 text-3xl font-bold tracking-tight text-navy-900 sm:text-4xl">
            Four Simple Steps to{' '}
            <span className="bg-gradient-to-r from-navy-700 to-accent-500 bg-clip-text text-transparent">
              Verification
            </span>
          </h2>
          <p className="mt-4 text-lg text-gray-500">
            From upload to trust — our streamlined process makes verification
            effortless.
          </p>
        </div>

        {/* Steps */}
        <div className="relative mt-20">
          {/* Connecting line (desktop) */}
          <div className="absolute left-0 right-0 top-16 hidden h-0.5 bg-gradient-to-r from-navy-200 via-accent-300 to-navy-200 lg:block" />

          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map(({ num, icon: Icon, title, description }, idx) => (
              <div
                key={title}
                className="scroll-animate relative text-center"
                style={{ animationDelay: `${idx * 150}ms` }}
              >
                {/* Circle */}
                <div className="relative mx-auto mb-6 flex h-32 w-32 flex-col items-center justify-center rounded-full border-2 border-navy-200 bg-white shadow-lg transition-transform duration-300 hover:scale-105">
                  <span className="text-xs font-bold tracking-widest text-accent-500">
                    STEP {num}
                  </span>
                  <Icon className="mt-1 h-8 w-8 text-navy-700" />
                </div>
                <h3 className="text-xl font-bold text-navy-900">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-gray-500">
                  {description}
                </p>
              </div>
            ))}
          </div>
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
    title: 'End-to-End Encryption',
    description:
      'All documents are encrypted at rest and in transit using AES-256 and TLS 1.3, ensuring your sensitive data never leaks.',
  },
  {
    icon: Eye,
    title: 'Privacy by Design',
    description:
      "We follow GDPR and data-minimization principles. We collect only what's needed and purge data on your schedule.",
  },
  {
    icon: KeyRound,
    title: 'Consent-Based Access',
    description:
      'No one sees your documents without your explicit, granular permission. Revoke access at any time with a single click.',
  },
];

function SecuritySection() {
  return (
    <section id="security" className="relative overflow-hidden py-24 sm:py-32">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid items-center gap-16 lg:grid-cols-2">
          {/* Left — visual */}
          <div className="scroll-animate relative">
            <div className="relative mx-auto max-w-md">
              {/* Background shape */}
              <div className="absolute -inset-4 rounded-3xl bg-gradient-to-br from-navy-100 to-accent-50 opacity-60 blur-2xl" />
              <div className="relative rounded-3xl border border-gray-200 bg-white p-8 shadow-elevated">
                <div className="flex items-center gap-3 border-b border-gray-100 pb-6">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-navy-700">
                    <ShieldCheck className="h-6 w-6 text-white" />
                  </div>
                  <div>
                    <p className="font-semibold text-navy-900">Security Status</p>
                    <p className="text-sm text-gray-400">All systems operational</p>
                  </div>
                </div>
                <div className="mt-6 space-y-4">
                  {[
                    { label: 'Encryption', status: 'AES-256 Active', ok: true },
                    { label: 'Data Residency', status: 'India / EU', ok: true },
                    { label: 'Compliance', status: 'GDPR Ready', ok: true },
                    { label: 'Last Audit', status: 'Nov 2026', ok: true },
                  ].map((item) => (
                    <div key={item.label} className="flex items-center justify-between rounded-xl bg-gray-50 px-4 py-3">
                      <span className="text-sm font-medium text-gray-600">{item.label}</span>
                      <span className="flex items-center gap-1.5 text-sm font-semibold text-success-600">
                        <CheckCircle2 className="h-4 w-4" />
                        {item.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Right — text */}
          <div>
            <span className="inline-block rounded-full bg-navy-100 px-4 py-1.5 text-xs font-semibold tracking-wide text-navy-700 uppercase">
              Security &amp; Privacy
            </span>
            <h2 className="mt-4 text-3xl font-bold tracking-tight text-navy-900 sm:text-4xl">
              Your Data Is{' '}
              <span className="bg-gradient-to-r from-navy-700 to-accent-500 bg-clip-text text-transparent">
                Non-Negotiable
              </span>
            </h2>
            <p className="mt-4 text-lg text-gray-500">
              We built OfferTrust with security at its core — not as an
              afterthought. Every layer is hardened so you can verify with
              confidence.
            </p>

            <div className="mt-10 space-y-8">
              {securityPoints.map(({ icon: Icon, title, description }) => (
                <div key={title} className="flex gap-4">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-navy-50">
                    <Icon className="h-5 w-5 text-navy-700" />
                  </div>
                  <div>
                    <h4 className="font-semibold text-navy-900">{title}</h4>
                    <p className="mt-1 text-sm leading-relaxed text-gray-500">
                      {description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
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
    <section className="relative overflow-hidden gradient-navy py-24 sm:py-32">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -left-32 -top-32 h-96 w-96 rounded-full bg-accent-500/10 blur-3xl" />
        <div className="absolute -bottom-32 -right-32 h-96 w-96 rounded-full bg-navy-400/10 blur-3xl" />
      </div>

      <div className="relative mx-auto max-w-3xl px-4 text-center sm:px-6 lg:px-8">
        <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl lg:text-5xl">
          Ready to Verify with Confidence?
        </h2>
        <p className="mt-4 text-lg text-white/60">
          Join thousands of candidates and organizations who trust OfferTrust to
          keep their hiring pipeline safe.
        </p>
        <div className="mt-10 flex flex-col justify-center gap-4 sm:flex-row">
          <Link
            to="/register"
            className="group inline-flex items-center justify-center gap-2 rounded-2xl bg-white px-8 py-4 text-sm font-semibold text-navy-900 shadow-xl transition-all hover:-translate-y-0.5 hover:shadow-2xl"
          >
            Get Started Free
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
          </Link>
          <a
            href="#features"
            onClick={(e) => {
              e.preventDefault();
              document.querySelector('#features')?.scrollIntoView({ behavior: 'smooth' });
            }}
            className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/20 px-8 py-4 text-sm font-semibold text-white transition-all hover:-translate-y-0.5 hover:bg-white/10"
          >
            Learn More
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
  useScrollAnimate();

  return (
    <>
      <HeroSection />
      <ProblemSection />
      <FeaturesSection />
      <HowItWorksSection />
      <SecuritySection />
      <CTASection />
    </>
  );
}
