import { AlertIcon } from './icons.jsx';
import { formatINR, formatPoints } from '../utils.js';

export function Spinner({ label = 'Loading…' }) {
  return (
    <span className="inline-flex items-center gap-2" role="status">
      <svg
        className="h-5 w-5 animate-spin text-brand-500"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" opacity="0.25" />
        <path
          d="M22 12a10 10 0 0 0-10-10v3a7 7 0 0 1 7 7h3z"
          fill="currentColor"
        />
      </svg>
      <span className="text-sm font-medium text-stone-600">{label}</span>
    </span>
  );
}

export function ErrorBanner({ message, title = 'Something went wrong' }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      aria-live="polite"
      className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-left"
    >
      <AlertIcon className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
      <div>
        <p className="text-sm font-semibold text-red-800">{title}</p>
        <p className="text-sm text-red-700">{message}</p>
      </div>
    </div>
  );
}

export function SuccessBanner({ children }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
    >
      {children}
    </div>
  );
}

/**
 * Animated progress towards the next reward.
 * `reward` is the normalised reward object from api.js.
 */
export function ProgressBar({ reward, pointsBalance, dark = false }) {
  if (!reward) return null;
  const percent = Math.min(Math.max(reward.progressPercent, 0), 100);
  const unlocked = reward.rewardUnlocked || reward.eligibleToRedeem;

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <p className={`text-sm font-semibold ${dark ? 'text-white' : 'text-charcoal'}`}>
          {formatPoints(pointsBalance)}
          <span className={dark ? 'text-stone-300' : 'text-stone-500'}>
            {' '}
            of {formatPoints(reward.thresholdPoints)}
          </span>
        </p>
        <p className={`text-sm font-medium ${dark ? 'text-brand-300' : 'text-brand-600'}`}>
          {unlocked
            ? `${formatINR(reward.discountValueInr)} reward unlocked`
            : `${formatPoints(reward.pointsToNextReward)} to your next reward`}
        </p>
      </div>
      <div
        className={`h-3.5 w-full overflow-hidden rounded-full ${dark ? 'bg-white/15' : 'bg-stone-200'}`}
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Progress to next reward: ${percent}%`}
      >
        <div
          className="progress-animated h-full rounded-full bg-gradient-to-r from-brand-400 to-flux"
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}

export function StatCard({ label, value, hint, icon: Icon }) {
  return (
    <div className="card flex items-start gap-4 !p-5">
      {Icon ? (
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
          <Icon className="h-6 w-6" />
        </span>
      ) : null}
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">
          {label}
        </p>
        <p className="mt-0.5 truncate text-2xl font-bold text-charcoal">{value}</p>
        {hint ? <p className="text-sm text-stone-500">{hint}</p> : null}
      </div>
    </div>
  );
}

export function StatusPill({ status }) {
  const value = String(status || '').toUpperCase();
  const styles =
    value === 'CONSUMED' || value === 'USED'
      ? 'bg-stone-200 text-stone-700'
      : value === 'ISSUED' || value === 'ACTIVE'
        ? 'bg-emerald-100 text-emerald-800'
        : value === 'EXPIRED' || value === 'SUSPENDED'
          ? 'bg-red-100 text-red-700'
          : 'bg-brand-100 text-brand-700';
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${styles}`}
    >
      {value || '—'}
    </span>
  );
}