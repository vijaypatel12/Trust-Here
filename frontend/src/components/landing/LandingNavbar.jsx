import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, Menu, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getRoleHomePath } from '../../utils/roles';
import './landing.css';

const navLinks = [
  { label: 'Home', href: '#home' },
  { label: 'Features', href: '#features' },
  { label: 'How It Works', href: '#how-it-works' },
  { label: 'About', href: '#security' },
];

export default function LandingNavbar() {
  const { isAuthenticated, user } = useAuth();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const dashboardPath = getRoleHomePath(user?.role);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleNavClick = (e, href) => {
    e.preventDefault();
    setMobileOpen(false);
    const el = document.querySelector(href);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const primaryButton = `rounded-md px-5 py-2.5 text-[0.95rem] font-semibold transition-all duration-300 hover:-translate-y-0.5 ${
    scrolled
      ? 'bg-(--lp-ink) text-white hover:bg-(--lp-navy)'
      : 'bg-(--lp-paper) text-(--lp-ink) hover:bg-white'
  }`;
  const textLink = `lp-link pb-1 text-[0.95rem] font-medium transition-colors ${
    scrolled
      ? 'text-(--lp-muted) hover:text-(--lp-ink)'
      : 'text-white/80 hover:text-white'
  }`;

  return (
    <header
      className={`lp fixed inset-x-0 top-0 z-50 border-b transition-all duration-300 ${
        scrolled
          ? 'border-(--lp-line) bg-(--lp-paper)/95 backdrop-blur-md'
          : 'border-transparent bg-transparent'
      }`}
    >
      <div className="mx-auto flex h-18 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Logo */}
        <a
          href="#home"
          onClick={(e) => handleNavClick(e, '#home')}
          className="flex items-center gap-3"
        >
          <div
            className={`flex h-9 w-9 items-center justify-center rounded-md transition-colors ${
              scrolled ? 'bg-(--lp-ink)' : 'bg-white/10'
            }`}
          >
            <ShieldCheck className="h-5 w-5 text-(--lp-gold)" strokeWidth={1.75} />
          </div>
          <span
            className={`lp-display text-2xl font-medium transition-colors ${
              scrolled ? 'text-(--lp-ink)' : 'text-white'
            }`}
          >
            Offer
            <em className={scrolled ? 'text-(--lp-brass)' : 'text-(--lp-gold)'}>Trust</em>
          </span>
        </a>

        {/* Desktop nav */}
        <nav className="hidden items-center gap-9 md:flex">
          {navLinks.map(({ label, href }) => (
            <a
              key={label}
              href={href}
              onClick={(e) => handleNavClick(e, href)}
              className={textLink}
            >
              {label}
            </a>
          ))}
        </nav>

        {/* Desktop CTA */}
        <div className="hidden items-center gap-6 md:flex">
          {isAuthenticated ? (
            <Link to={dashboardPath} className={primaryButton}>
              Go to Dashboard
            </Link>
          ) : (
            <>
              <Link to="/login" className={textLink}>
                Login
              </Link>
              <Link to="/register" className={primaryButton}>
                Get Started
              </Link>
            </>
          )}
        </div>

        {/* Mobile hamburger */}
        <button
          onClick={() => setMobileOpen(!mobileOpen)}
          aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={mobileOpen}
          className={`rounded-md p-2 md:hidden ${
            scrolled ? 'text-(--lp-ink)' : 'text-white'
          }`}
        >
          {mobileOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>

      {/* Mobile menu */}
      <div
        className={`overflow-hidden transition-all duration-300 md:hidden ${
          mobileOpen ? 'max-h-96' : 'max-h-0'
        }`}
      >
        <div className="space-y-1 bg-(--lp-paper) px-4 pb-6 pt-2 shadow-lg">
          {navLinks.map(({ label, href }) => (
            <a
              key={label}
              href={href}
              onClick={(e) => handleNavClick(e, href)}
              className="block rounded-md px-4 py-2.5 text-base font-medium text-(--lp-text) hover:bg-(--lp-paper-2)"
            >
              {label}
            </a>
          ))}
          <div className="mt-4 flex flex-col gap-2 border-t border-(--lp-line) pt-4">
            {isAuthenticated ? (
              <Link
                to={dashboardPath}
                onClick={() => setMobileOpen(false)}
                className="rounded-md bg-(--lp-ink) px-4 py-3 text-center text-base font-semibold text-white hover:bg-(--lp-navy)"
              >
                Go to Dashboard
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-md px-4 py-3 text-center text-base font-medium text-(--lp-ink) hover:bg-(--lp-paper-2)"
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-md bg-(--lp-ink) px-4 py-3 text-center text-base font-semibold text-white hover:bg-(--lp-navy)"
                >
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
