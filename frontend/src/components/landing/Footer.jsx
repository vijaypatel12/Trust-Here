import { ShieldCheck } from 'lucide-react';

const footerLinks = {
  Product: ['Features', 'How It Works', 'Pricing', 'API Docs'],
  Company: ['About Us', 'Careers', 'Blog', 'Press'],
  Resources: ['Help Center', 'Privacy Policy', 'Terms of Service', 'Contact'],
};

const CURRENT_YEAR = new Date().getFullYear();

export default function Footer() {
  return (
    <footer className="border-t border-gray-200 bg-white">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid gap-12 md:grid-cols-2 lg:grid-cols-5">
          {/* Brand */}
          <div className="lg:col-span-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-navy-700">
                <ShieldCheck className="h-5 w-5 text-white" />
              </div>
              <span className="text-xl font-bold tracking-tight text-navy-900">
                Offer<span className="text-navy-600">Trust</span>
              </span>
            </div>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-gray-500">
              AI-powered recruitment offer verification platform. Protecting
              candidates and organizations from job offer fraud with
              cutting-edge technology.
            </p>
            <div className="mt-6 flex gap-3">
              {['X', 'In', 'GH'].map((label) => (
                <span
                  key={label}
                  className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg bg-gray-100 text-xs font-bold text-gray-500 transition-colors hover:bg-navy-100 hover:text-navy-700"
                >
                  {label}
                </span>
              ))}
            </div>
          </div>

          {/* Links */}
          {Object.entries(footerLinks).map(([heading, links]) => (
            <div key={heading}>
              <h4 className="text-sm font-semibold text-navy-900">{heading}</h4>
              <ul className="mt-4 space-y-3">
                {links.map((link) => (
                  <li key={link}>
                    <a
                      href="#"
                      className="text-sm text-gray-500 transition-colors hover:text-navy-700"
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
        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-gray-100 pt-8 sm:flex-row">
          <p className="text-sm text-gray-400">
            &copy; {CURRENT_YEAR} OfferTrust. All rights reserved.
          </p>
          <div className="flex gap-6">
            <a href="#" className="text-sm text-gray-400 hover:text-gray-600">Privacy</a>
            <a href="#" className="text-sm text-gray-400 hover:text-gray-600">Terms</a>
            <a href="#" className="text-sm text-gray-400 hover:text-gray-600">Cookies</a>
          </div>
        </div>
      </div>
    </footer>
  );
}
