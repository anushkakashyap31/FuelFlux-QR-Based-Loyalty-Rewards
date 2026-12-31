import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { REDEEM_STORAGE_KEY } from '../components/RedeemPanel.jsx';
import { formatDateTime, formatINR, formatPoints } from '../utils.js';
import { CheckIcon, CopyIcon, FuelIcon, TicketIcon } from '../components/icons.jsx';

function loadVoucher(state) {
  if (state?.voucher) return state.voucher;
  try {
    const saved = sessionStorage.getItem(REDEEM_STORAGE_KEY);
    return saved ? JSON.parse(saved) : null;
  } catch {
    return null;
  }
}

export default function Redeem() {
  const { state } = useLocation();
  const voucher = loadVoucher(state);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState('');

  if (!voucher?.voucherCode) {
    return (
      <section className="mx-auto w-full max-w-2xl px-4 py-14 text-center sm:px-6">
        <div className="card">
          <TicketIcon className="mx-auto h-10 w-10 text-brand-500" />
          <h1 className="mt-4 text-2xl font-extrabold text-charcoal">
            No voucher to show yet
          </h1>
          <p className="mt-2 text-stone-600">
            When your balance reaches 150 points you can redeem a ₹150
            discount voucher from your rewards page.
          </p>
          <Link to="/lookup" className="btn-primary mt-6">
            Check my rewards
          </Link>
        </div>
      </section>
    );
  }

  async function copyCode() {
    setCopyError('');
    try {
      await navigator.clipboard.writeText(voucher.voucherCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopyError('Copying was blocked — please note the code down manually.');
    }
  }

  const lookupPath = voucher.vehicleNumber
    ? `/lookup?vehicle=${encodeURIComponent(voucher.vehicleNumber)}`
    : '/lookup';

  return (
    <section className="mx-auto w-full max-w-2xl px-4 py-10 sm:px-6">
      <div className="text-center">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-brand-500 text-white shadow-glow">
          <CheckIcon className="h-8 w-8" />
        </span>
        <h1 className="mt-5 text-3xl font-extrabold tracking-tight text-charcoal">
          Your reward is ready
        </h1>
        <p className="mt-2 text-stone-600">
          Show this voucher code at the station on your next visit to get{' '}
          {formatINR(voucher.discountValueInr)} off.
        </p>
      </div>

      {/* Ticket */}
      <div className="mt-8 overflow-hidden rounded-2xl bg-ink text-white shadow-card">
        <div className="flex items-center justify-between gap-4 px-6 pt-6 sm:px-8">
          <p className="flex items-center gap-2 text-sm font-semibold uppercase tracking-widest text-brand-300">
            <TicketIcon className="h-5 w-5" /> FuelFlux voucher
          </p>
          <p className="text-3xl font-extrabold text-brand-400">
            {formatINR(voucher.discountValueInr)} off
          </p>
        </div>

        <div className="relative my-6 border-t-2 border-dashed border-white/20">
          <span className="absolute -left-4 -top-4 h-8 w-8 rounded-full bg-stone-100" aria-hidden="true" />
          <span className="absolute -right-4 -top-4 h-8 w-8 rounded-full bg-stone-100" aria-hidden="true" />
        </div>

        <div className="px-6 pb-6 text-center sm:px-8 sm:pb-8">
          <p className="text-xs font-semibold uppercase tracking-widest text-stone-400">
            Voucher code
          </p>
          <p className="mt-2 break-all font-mono text-3xl font-extrabold tracking-widest sm:text-4xl">
            {voucher.voucherCode}
          </p>
          <button type="button" onClick={copyCode} className="btn-primary mt-5">
            {copied ? (
              <>
                <CheckIcon className="h-5 w-5" /> Copied
              </>
            ) : (
              <>
                <CopyIcon className="h-5 w-5" /> Copy code
              </>
            )}
          </button>
          <p aria-live="polite" className="mt-2 min-h-5 text-sm text-brand-300">
            {copied ? 'Voucher code copied to your clipboard.' : copyError}
          </p>

          <dl className="mt-4 grid grid-cols-2 gap-4 rounded-2xl bg-white/5 p-4 text-left ring-1 ring-white/10 sm:grid-cols-3">
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-stone-400">
                Points used
              </dt>
              <dd className="mt-1 font-bold">{formatPoints(voucher.pointsDeducted)}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-stone-400">
                Balance left
              </dt>
              <dd className="mt-1 font-bold">
                {formatPoints(voucher.remainingPointsBalance)}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-stone-400">
                Issued
              </dt>
              <dd className="mt-1 font-bold">{formatDateTime(voucher.createdAt)}</dd>
            </div>
          </dl>
          {voucher.vehicleNumber ? (
            <p className="mt-4 text-sm text-stone-400">
              For vehicle{' '}
              <span className="font-semibold text-stone-200">
                {voucher.vehicleNumber}
              </span>
            </p>
          ) : null}
        </div>
      </div>

      <div className="card mt-6">
        <h2 className="flex items-center gap-2 font-bold text-charcoal">
          <FuelIcon className="h-5 w-5 text-brand-600" />
          How to use it
        </h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-stone-600">
          <li>Visit any participating FuelFlux station.</li>
          <li>Show this voucher code to the station team before you pay.</li>
          <li>
            They’ll verify the code and apply your{' '}
            {formatINR(voucher.discountValueInr)} discount. Each voucher can
            be used once.
          </li>
        </ol>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link to={lookupPath} className="btn-dark">
            View my rewards
          </Link>
          <Link to="/scan" className="btn-outline">
            Earn more points
          </Link>
        </div>
      </div>
    </section>
  );
}