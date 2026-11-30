import { ShieldCheck } from 'lucide-react';
import './landing.css';

const footerLinks = {
  Product: ['Features', 'How It Works', 'Pricing', 'API Docs'],
  Company: ['About Us', 'Careers', 'Blog', 'Press'],
  Resources: ['Help Center', 'Privacy Policy', 'Terms of Service', 'Contact'],
};

const CURRENT_YEAR = new Date().getFullYear();

export default function Footer() {
  return (
    <footer className="lp border-t border-(--lp-line) bg-(--lp-paper)">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid gap-12 md:grid-cols-2 lg:grid-cols-5">
          {/* Brand */}
          <div className="lg:col-span-2">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-md bg-(--lp-ink)">
                <ShieldCheck className="h-5 w-5 text-(--lp-gold)" strokeWidth={1.75} />
              </div>
              <span className="lp-display text-2xl font-medium text-(--lp-ink)">
                Offer<em className="text-(--lp-brass)">Trust</em>
              </span>
            </div>
            <p className="mt-4 max-w-sm leading-relaxed text-(--lp-muted)">
              Offer letter verification for candidates and employers,
              protecting both from job offer fraud.
            </p>
            <div className="mt-6 flex gap-3">
              {['X', 'In', 'GH'].map((label) => (
                <span
                  key={label}
                  className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-md border border-(--lp-line) text-xs font-semibold text-(--lp-muted) transition-colors hover:border-(--lp-ink) hover:text-(--lp-ink)"
                >
                  {label}
                </span>
              ))}
            </div>
          </div>

          {/* Links */}
          {Object.entries(footerLinks).map(([heading, links]) => (
            <div key={heading}>
              <h4 className="text-xs font-semibold tracking-[0.16em] text-(--lp-ink) uppercase">
                {heading}
              </h4>
              <ul className="mt-4 space-y-3">
                {links.map((link) => (
                  <li key={link}>
                    <a
                      href="#"
                      className="lp-link pb-0.5 text-[0.95rem] text-(--lp-muted) transition-colors hover:text-(--lp-ink)"
                    >
                      {link}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Bottom */}
        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-(--lp-line) pt-8 sm:flex-row">
          <p className="text-sm text-(--lp-muted)">
            &copy; {CURRENT_YEAR} OfferTrust. All rights reserved.
          </p>
          <div className="flex gap-6">
            <a href="#" className="text-sm text-(--lp-muted) hover:text-(--lp-ink)">Privacy</a>
            <a href="#" className="text-sm text-(--lp-muted) hover:text-(--lp-ink)">Terms</a>
            <a href="#" className="text-sm text-(--lp-muted) hover:text-(--lp-ink)">Cookies</a>
          </div>
        </div>
      </div>
    </footer>
  );
}
