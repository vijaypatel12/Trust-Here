import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, Menu, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getRoleHomePath } from '../../utils/roles';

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

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-all duration-300 ${
        scrolled
          ? 'bg-white/90 shadow-md backdrop-blur-xl'
          : 'bg-transparent'
      }`}
    >
      <div className="mx-auto flex h-18 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Logo */}
        <a
          href="#home"
          onClick={(e) => handleNavClick(e, '#home')}
          className="flex items-center gap-2.5"
        >
          <div
            className={`flex h-9 w-9 items-center justify-center rounded-xl transition-colors ${
              scrolled ? 'bg-navy-700' : 'bg-white/15'
            }`}
          >
            <ShieldCheck className={`h-5 w-5 ${scrolled ? 'text-white' : 'text-accent-400'}`} />
          </div>
          <span
            className={`text-xl font-bold tracking-tight transition-colors ${
              scrolled ? 'text-navy-900' : 'text-white'
            }`}
          >
            Offer<span className={scrolled ? 'text-navy-600' : 'text-accent-400'}>Trust</span>
          </span>
        </a>

        {/* Desktop nav */}
        <nav className="hidden items-center gap-1 md:flex">
          {navLinks.map(({ label, href }) => (
            <a
              key={label}
              href={href}
              onClick={(e) => handleNavClick(e, href)}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                scrolled
                  ? 'text-gray-600 hover:bg-gray-100 hover:text-navy-900'
                  : 'text-white/75 hover:bg-white/10 hover:text-white'
              }`}
            >
              {label}
            </a>
          ))}
        </nav>

        {/* Desktop CTA */}
        <div className="hidden items-center gap-3 md:flex">
          {isAuthenticated ? (
            <Link
              to={dashboardPath}
              className={`rounded-xl px-5 py-2.5 text-sm font-semibold transition-all ${
                scrolled
                  ? 'bg-navy-700 text-white shadow-md hover:bg-navy-800 hover:shadow-lg'
                  : 'bg-white text-navy-900 shadow-lg hover:bg-white/90 hover:shadow-xl'
              }`}
            >
              Go to Dashboard
            </Link>
          ) : (
            <>
              <Link
                to="/login"
                className={`rounded-xl px-4 py-2 text-sm font-medium transition-colors ${
                  scrolled
                    ? 'text-navy-700 hover:bg-gray-100'
                    : 'text-white/80 hover:text-white'
                }`}
              >
                Login
              </Link>
              <Link
                to="/register"
                className={`rounded-xl px-5 py-2.5 text-sm font-semibold transition-all ${
                  scrolled
                    ? 'bg-navy-700 text-white shadow-md hover:bg-navy-800 hover:shadow-lg'
                    : 'bg-white text-navy-900 shadow-lg hover:bg-white/90 hover:shadow-xl'
                }`}
              >
                Get Started
              </Link>
            </>
          )}
        </div>

        {/* Mobile hamburger */}
        <button
          onClick={() => setMobileOpen(!mobileOpen)}
          className={`rounded-lg p-2 md:hidden ${
            scrolled ? 'text-navy-900' : 'text-white'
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
        <div className="space-y-1 bg-white px-4 pb-6 pt-2 shadow-lg">
          {navLinks.map(({ label, href }) => (
            <a
              key={label}
              href={href}
              onClick={(e) => handleNavClick(e, href)}
              className="block rounded-lg px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-100"
            >
              {label}
            </a>
          ))}
          <div className="mt-4 flex flex-col gap-2 border-t border-gray-100 pt-4">
            {isAuthenticated ? (
              <Link
                to={dashboardPath}
                onClick={() => setMobileOpen(false)}
                className="rounded-xl bg-navy-700 px-4 py-2.5 text-center text-sm font-semibold text-white hover:bg-navy-800"
              >
                Go to Dashboard
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-xl px-4 py-2.5 text-center text-sm font-medium text-navy-700 hover:bg-gray-100"
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-xl bg-navy-700 px-4 py-2.5 text-center text-sm font-semibold text-white hover:bg-navy-800"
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
