import { useEffect, useState } from 'react';
import { Building2, Check } from 'lucide-react';
import { prefersReducedMotion } from './motion';
import './landing.css';

const CHECKS = [
  'Issuer domain matches the company record',
  'Signatory is an authorised HR contact',
  'No duplicate of this letter on file',
  'Compensation is consistent with the role',
];
const FINAL_SCORE = 96;

const LETTER_FIELDS = [
  ['Position', 'Senior Analyst'],
  ['Start date', '12 Jan 2027'],
  ['Location', 'Bengaluru'],
  ['Signed by', 'Head of HR'],
];

/**
 * Plays the verification sequence: one check completes per beat, the letter
 * is stamped, the result holds, then the sequence starts again.
 *
 * @param {object} props
 * @param {boolean} [props.compact=false] - Shorter letter, for narrow side panels.
 */
export default function VerificationVisual({ compact = false }) {
  const total = CHECKS.length;
  const [step, setStep] = useState(() => (prefersReducedMotion() ? total : 0));
  const done = step >= total;

  useEffect(() => {
    if (prefersReducedMotion()) return undefined;
    const timer = setTimeout(
      () => setStep((s) => (s >= total ? 0 : s + 1)),
      done ? 4200 : 950,
    );
    return () => clearTimeout(timer);
  }, [step, done, total]);

  const score = Math.round((FINAL_SCORE * Math.min(step, total)) / total);

  return (
    <div className="relative mx-auto w-full max-w-md lg:max-w-none" aria-hidden="true">
      {/* The offer letter */}
      <div className="lp-float relative w-[84%] rounded-sm bg-(--lp-paper) p-6 shadow-[0_30px_60px_-20px_rgb(0_0_0/0.55)] sm:p-8">
        <div className="flex items-start justify-between border-b border-(--lp-line) pb-4">
          <div>
            <p className="lp-display text-xl font-medium text-(--lp-ink)">
              Offer of Employment
            </p>
            <p className="mt-1 text-xs tracking-wide text-(--lp-muted)">
              Ref. OT-2026-1183 &middot; Private &amp; confidential
            </p>
          </div>
          <div className="flex h-9 w-9 items-center justify-center rounded-sm border border-(--lp-line) text-(--lp-navy)">
            <Building2 className="h-4 w-4" />
          </div>
        </div>

        {/* Letter body, drawn as text lines */}
        <div className="mt-5 space-y-2.5">
          {[92, 100, 96, 70].map((w, i) => (
            <div key={i} className="h-1.5 rounded-full bg-(--lp-line)" style={{ width: `${w}%` }} />
          ))}
        </div>
        <div className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 text-xs">
          {LETTER_FIELDS.slice(0, compact ? 2 : 4).map(([k, v]) => (
            <div key={k}>
              <p className="tracking-wide text-(--lp-muted) uppercase">{k}</p>
              <p className="mt-0.5 font-semibold text-(--lp-ink)">{v}</p>
            </div>
          ))}
        </div>
        <div className="mt-5 space-y-2.5 pb-28">
          {(compact ? [54] : [100, 88, 54]).map((w, i) => (
            <div key={i} className="h-1.5 rounded-full bg-(--lp-line)" style={{ width: `${w}%` }} />
          ))}
        </div>

        {/* Scan line while checks run */}
        {!done && <span className="lp-scan" />}

        {/* Stamp once every check has passed */}
        {done && (
          <div className="lp-stamp absolute right-6 bottom-[5.5rem] flex h-20 w-20 flex-col items-center justify-center rounded-full border-2 border-emerald-700 text-emerald-700 outline-1 outline-offset-2 outline-emerald-700/50 sm:right-8">
            <Check className="h-5 w-5" strokeWidth={2.5} />
            <span className="text-[0.6rem] font-bold tracking-[0.16em]">VERIFIED</span>
          </div>
        )}
      </div>

      {/* The running checklist */}
      <div className="relative -mt-20 ml-auto w-[82%] rounded-sm border border-(--lp-line) bg-white p-5 shadow-[0_24px_48px_-16px_rgb(0_0_0/0.45)] sm:p-6">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold tracking-[0.14em] text-(--lp-muted) uppercase">
            Verification
          </p>
          <p className="text-xs text-(--lp-muted)">
            {done ? 'Complete' : `Check ${Math.min(step + 1, total)} of ${total}`}
          </p>
        </div>

        <ul className="mt-4 space-y-3">
          {CHECKS.map((label, i) => {
            const passed = i < step;
            const active = i === step;
            return (
              <li key={label} className="flex items-start gap-3 text-sm">
                <span
                  className={`mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full border transition-colors duration-300 ${
                    passed
                      ? 'border-emerald-700 bg-emerald-700 text-white'
                      : 'border-gray-300 text-transparent'
                  }`}
                >
                  {passed ? (
                    <Check className="h-3 w-3" strokeWidth={3} />
                  ) : (
                    active && <span className="lp-pulse h-1.5 w-1.5 rounded-full bg-(--lp-brass)" />
                  )}
                </span>
                <span
                  className={`leading-snug transition-colors duration-300 ${
                    passed ? 'text-(--lp-text)' : 'text-gray-400'
                  }`}
                >
                  {label}
                </span>
              </li>
            );
          })}
        </ul>

        <div className="mt-5 border-t border-(--lp-line) pt-4">
          <div className="flex items-baseline justify-between">
            <span className="text-sm font-medium text-(--lp-muted)">Trust score</span>
            <span className="lp-display text-3xl font-medium text-(--lp-ink) tabular-nums">
              {score}
              <span className="text-base text-(--lp-muted)"> / 100</span>
            </span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-gray-100">
            <div
              className={`h-full rounded-full transition-[width,background-color] duration-700 ease-out ${
                done ? 'bg-emerald-700' : 'bg-(--lp-navy)'
              }`}
              style={{ width: `${score}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
