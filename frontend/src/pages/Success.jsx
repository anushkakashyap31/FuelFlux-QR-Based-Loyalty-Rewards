import { Link, useLocation } from 'react-router-dom';
import { SCAN_STORAGE_KEY } from './Scan.jsx';
import { formatINR, formatPoints, stationLabel } from '../utils.js';
import { ProgressBar } from '../components/ui.jsx';
import RedeemPanel from '../components/RedeemPanel.jsx';
import {
  ArrowRightIcon,
  CheckIcon,
  GiftIcon,
  QrIcon,
  StarIcon,
} from '../components/icons.jsx';

function loadResult(state) {
  if (state?.result) return state.result;
  try {
    const saved = sessionStorage.getItem(SCAN_STORAGE_KEY);
    return saved ? JSON.parse(saved) : null;
  } catch {
    return null;
  }
}

export default function Success() {
  const { state } = useLocation();
  const result = loadResult(state);

  if (!result) {
    return (
      <section className="mx-auto w-full max-w-2xl px-4 py-14 text-center sm:px-6">
        <div className="card">
          <h1 className="text-2xl font-extrabold text-charcoal">
            No recent fill-up to show
          </h1>
          <p className="mt-2 text-stone-600">
            Scan a station QR and record a fill-up, and your points summary
            will appear here.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link to="/scan" className="btn-primary">
              <QrIcon className="h-5 w-5" /> Scan &amp; earn
            </Link>
            <Link to="/lookup" className="btn-outline">
              Check my rewards
            </Link>
          </div>
        </div>
      </section>
    );
  }

  const { vehicle, reward } = result;
  const unlocked = reward?.rewardUnlocked || reward?.eligibleToRedeem;
  const lookupPath = vehicle?.vehicleNumber
    ? `/lookup?vehicle=${encodeURIComponent(vehicle.vehicleNumber)}`
    : '/lookup';
  const scanAgainPath = result.station?.id
    ? `/scan?station=${encodeURIComponent(result.station.id)}`
    : '/scan';

  return (
    <section className="mx-auto w-full max-w-2xl px-4 py-10 sm:px-6">
      <div className="overflow-hidden rounded-2xl bg-ink text-white shadow-card">
        <div className="p-6 text-center sm:p-8">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-brand-500 shadow-glow">
            <CheckIcon className="h-8 w-8" />
          </span>
          <h1 className="mt-5 text-3xl font-extrabold tracking-tight">
            Points credited!
          </h1>
          <p className="mt-2 text-stone-300">
            Thanks{vehicle?.customerName ? `, ${vehicle.customerName.split(' ')[0]}` : ''}
            {result.station ? ` — ${stationLabel(result.station)}` : ''}.
          </p>

          <p className="mt-7 text-sm font-semibold uppercase tracking-widest text-brand-300">
            You earned
          </p>
          <p className="mt-1 text-6xl font-extrabold text-brand-400">
            +{Math.round(result.pointsEarned || 0)}
            <span className="ml-2 text-2xl font-bold text-white">pts</span>
          </p>
          <p className="mt-2 text-sm text-stone-400">
            on a {formatINR(result.fillUpAmount)} fill-up
            {vehicle?.vehicleNumber ? ` · ${vehicle.vehicleNumber}` : ''}
          </p>

          <div className="mt-8 rounded-2xl bg-white/5 p-5 text-left ring-1 ring-white/10">
            <div className="mb-4 flex items-baseline justify-between gap-3">
              <p className="text-sm font-semibold text-stone-300">
                Points balance
              </p>
              <p className="text-2xl font-extrabold">
                {formatPoints(vehicle?.pointsBalance)}
              </p>
            </div>
            <ProgressBar
              reward={reward}
              pointsBalance={vehicle?.pointsBalance}
              dark
            />
            <p aria-live="polite" className="mt-3 text-sm text-stone-300">
              {unlocked ? (
                <span className="inline-flex items-center gap-1.5 font-semibold text-brand-300">
                  <GiftIcon className="h-4 w-4" />
                  You’ve unlocked a {formatINR(reward.discountValueInr)} reward
                  — redeem it below.
                </span>
              ) : (
                <>
                  Just {formatPoints(reward?.pointsToNextReward)} more to unlock{' '}
                  {formatINR(reward?.discountValueInr)} off your fuel.
                </>
              )}
            </p>
          </div>

          {result.transactionRef ? (
            <p className="mt-5 text-xs text-stone-500">
              Transaction reference:{' '}
              <span className="font-mono font-semibold text-stone-300">
                {result.transactionRef}
              </span>
            </p>
          ) : null}
        </div>
      </div>

      <div className="card mt-6 space-y-4">
        <RedeemPanel
          vehicleNumber={vehicle?.vehicleNumber}
          stationId={result.station?.id}
          reward={reward}
          pointsBalance={vehicle?.pointsBalance}
        />
        <div className="flex flex-wrap gap-3">
          <Link to={lookupPath} className="btn-dark">
            <StarIcon className="h-5 w-5" />
            View my rewards &amp; history
          </Link>
          <Link to={scanAgainPath} className="btn-outline">
            Scan again
            <ArrowRightIcon className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}