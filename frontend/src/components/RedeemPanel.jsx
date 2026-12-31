import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { redeemReward } from '../api.js';
import { formatINR, formatPoints } from '../utils.js';
import { ErrorBanner, Spinner } from './ui.jsx';
import { GiftIcon } from './icons.jsx';

export const REDEEM_STORAGE_KEY = 'fuelflux:lastVoucher';

/**
 * "Redeem ₹150" button with an inline confirmation step.
 * On success the voucher is persisted to sessionStorage (so /redeem
 * survives a refresh) and we navigate to the voucher page.
 */
export default function RedeemPanel({
  vehicleNumber,
  stationId,
  reward,
  pointsBalance,
}) {
  const navigate = useNavigate();
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!reward?.eligibleToRedeem || !vehicleNumber) return null;

  const discount = reward.discountValueInr;
  const threshold = reward.thresholdPoints;

  async function handleRedeem() {
    setSubmitting(true);
    setError('');
    try {
      const voucher = await redeemReward({ vehicleNumber, stationId });
      try {
        sessionStorage.setItem(REDEEM_STORAGE_KEY, JSON.stringify(voucher));
      } catch {
        /* sessionStorage unavailable — router state still carries it */
      }
      navigate('/redeem', { state: { voucher } });
    } catch (err) {
      setError(err.message || 'Could not redeem your reward. Please try again.');
      setConfirming(false);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-3">
      <ErrorBanner message={error} title="Redemption failed" />
      {!confirming ? (
        <button
          type="button"
          className="btn-primary w-full sm:w-auto"
          onClick={() => setConfirming(true)}
        >
          <GiftIcon className="h-5 w-5" />
          Redeem {formatINR(discount)} reward
        </button>
      ) : (
        <div className="rounded-2xl border border-brand-200 bg-brand-50 p-4">
          <p className="text-sm font-semibold text-charcoal">
            Redeem {formatPoints(threshold)} for a {formatINR(discount)} fuel
            discount voucher?
          </p>
          <p className="mt-1 text-sm text-stone-600">
            Your balance is {formatPoints(pointsBalance)}. After redeeming,
            about {formatPoints(Math.max(pointsBalance - threshold, 0))} will
            remain. Show the voucher code at the station to use it.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              className="btn-primary"
              onClick={handleRedeem}
              disabled={submitting}
            >
              {submitting ? <Spinner label="Redeeming…" /> : 'Yes, redeem now'}
            </button>
            <button
              type="button"
              className="btn-outline"
              onClick={() => setConfirming(false)}
              disabled={submitting}
            >
              Not yet
            </button>
          </div>
        </div>
      )}
    </div>
  );
}