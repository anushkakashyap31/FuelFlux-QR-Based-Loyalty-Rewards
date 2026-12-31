import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { getRewards } from '../api.js';
import { formatINR, formatPoints, normalizeVehicleNumber } from '../utils.js';
import { ErrorBanner, ProgressBar, Spinner, StatusPill } from '../components/ui.jsx';
import { FillUpHistory, RedemptionHistory } from '../components/HistoryList.jsx';
import RedeemPanel from '../components/RedeemPanel.jsx';
import { CarIcon, GiftIcon, QrIcon, StarIcon } from '../components/icons.jsx';

export default function Lookup() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialVehicle = normalizeVehicleNumber(searchParams.get('vehicle') || '');

  const [vehicleInput, setVehicleInput] = useState(initialVehicle);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  const fetchRewards = useCallback(async (vehicleNumber) => {
    const normalized = normalizeVehicleNumber(vehicleNumber);
    if (!normalized) {
      setError('Please enter your vehicle number.');
      return;
    }
    setLoading(true);
    setError('');
    setSearched(true);
    try {
      const result = await getRewards(normalized);
      setData(result);
    } catch (err) {
      setData(null);
      setError(
        err.status === 404
          ? `We couldn't find any rewards for ${normalized} yet. Scan a station QR after your next fill-up to start earning.`
          : err.message || 'We could not load your rewards. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  // Auto-load when arriving from the success page (?vehicle=...).
  useEffect(() => {
    if (initialVehicle) fetchRewards(initialVehicle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleSubmit(event) {
    event.preventDefault();
    const normalized = normalizeVehicleNumber(vehicleInput);
    setVehicleInput(normalized);
    if (normalized) setSearchParams({ vehicle: normalized }, { replace: true });
    fetchRewards(normalized);
  }

  const vehicle = data?.vehicle;
  const reward = data?.reward;

  return (
    <section className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6">
      <div className="rounded-2xl bg-ink p-6 text-white shadow-card sm:p-8">
        <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-widest text-brand-300">
          <StarIcon className="h-4 w-4" /> My Rewards
        </p>
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight">
          Check your points balance
        </h1>
        <p className="mt-2 max-w-xl text-stone-300">
          Enter your vehicle number to see your points, how close you are to
          the next ₹150 reward, and your full history.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-3 sm:flex-row">
          <div className="flex-1">
            <label htmlFor="lookupVehicle" className="sr-only">
              Vehicle number
            </label>
            <input
              id="lookupVehicle"
              className="field-input !border-white/20 !bg-white/10 text-lg font-bold uppercase tracking-wider !text-white placeholder:font-normal placeholder:normal-case placeholder:tracking-normal placeholder:!text-stone-400"
              placeholder="e.g. MP09AB1234"
              autoComplete="off"
              autoCapitalize="characters"
              value={vehicleInput}
              onChange={(e) => setVehicleInput(e.target.value.toUpperCase())}
            />
          </div>
          <button type="submit" className="btn-primary" disabled={loading}>
            {loading ? <Spinner label="Looking up…" /> : 'View my rewards'}
          </button>
        </form>
      </div>

      <div className="mt-6 space-y-6">
        <ErrorBanner message={error} title="Rewards lookup" />

        {loading && !data ? (
          <div className="card flex justify-center py-10">
            <Spinner label="Loading your rewards…" />
          </div>
        ) : null}

        {!searched && !data ? (
          <div className="card text-center">
            <CarIcon className="mx-auto h-10 w-10 text-brand-500" />
            <h2 className="mt-3 text-lg font-bold text-charcoal">
              Your points live with your vehicle
            </h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-stone-600">
              No password needed — just your registration number. Earn 1 point
              for every ₹10 of fuel, and redeem 150 points for ₹150 off.
            </p>
            <Link to="/scan" className="btn-outline mt-5">
              <QrIcon className="h-5 w-5" /> Earn points now
            </Link>
          </div>
        ) : null}

        {data && vehicle ? (
          <>
            <div className="card">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                    Vehicle
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-3 text-2xl font-extrabold tracking-wide text-charcoal">
                    {vehicle.vehicleNumber || normalizeVehicleNumber(vehicleInput)}
                    {vehicle.vehicleStatus ? (
                      <StatusPill status={vehicle.vehicleStatus} />
                    ) : null}
                  </p>
                  {vehicle.customerName ? (
                    <p className="mt-1 text-sm text-stone-600">
                      {vehicle.customerName}
                      {vehicle.address ? ` · ${vehicle.address}` : ''}
                    </p>
                  ) : null}
                </div>
                <div className="text-right">
                  <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                    Points balance
                  </p>
                  <p className="mt-1 text-4xl font-extrabold text-brand-600">
                    {Math.round(vehicle.pointsBalance)}
                    <span className="ml-1 text-lg font-bold text-charcoal">pts</span>
                  </p>
                </div>
              </div>

              <div className="mt-6">
                <ProgressBar reward={reward} pointsBalance={vehicle.pointsBalance} />
              </div>

              <p aria-live="polite" className="mt-3 text-sm text-stone-600">
                {reward.eligibleToRedeem ? (
                  <span className="inline-flex items-center gap-1.5 font-semibold text-brand-700">
                    <GiftIcon className="h-4 w-4" />
                    You can redeem {formatINR(reward.discountValueInr)} off right now.
                  </span>
                ) : (
                  <>
                    Earn {formatPoints(reward.pointsToNextReward)} more to unlock{' '}
                    {formatINR(reward.discountValueInr)} off — that’s about{' '}
                    {formatINR(reward.pointsToNextReward * 10)} of fuel at the
                    default rate.
                  </>
                )}
              </p>

              <div className="mt-5">
                <RedeemPanel
                  vehicleNumber={vehicle.vehicleNumber}
                  reward={reward}
                  pointsBalance={vehicle.pointsBalance}
                />
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <div className="card">
                <h2 className="text-lg font-bold text-charcoal">Fill-up history</h2>
                <p className="mb-2 text-sm text-stone-500">
                  Points earned at FuelFlux stations.
                </p>
                <FillUpHistory fillUps={data.history.fillUps} />
              </div>
              <div className="card">
                <h2 className="text-lg font-bold text-charcoal">Rewards redeemed</h2>
                <p className="mb-2 text-sm text-stone-500">
                  Vouchers you’ve claimed and their status.
                </p>
                <RedemptionHistory redemptions={data.history.redemptions} />
              </div>
            </div>
          </>
        ) : null}
      </div>
    </section>
  );
}