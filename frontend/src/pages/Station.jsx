import { useCallback, useEffect, useState } from 'react';
import { consumeVoucher, getStationSummary, getStations } from '../api.js';
import {
  formatDateTime,
  formatINR,
  formatPoints,
  stationLabel,
} from '../utils.js';
import {
  ErrorBanner,
  Spinner,
  StatCard,
  StatusPill,
  SuccessBanner,
} from '../components/ui.jsx';
import {
  ChartIcon,
  CheckIcon,
  FuelIcon,
  GiftIcon,
  StarIcon,
  TicketIcon,
} from '../components/icons.jsx';

export default function Station() {
  const [stations, setStations] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState('');
  const [loadingStations, setLoadingStations] = useState(true);
  const [loadingSummary, setLoadingSummary] = useState(false);

  const [pin, setPin] = useState('');
  const [unlocked, setUnlocked] = useState(false);
  const [voucherCode, setVoucherCode] = useState('');
  const [consuming, setConsuming] = useState(false);
  const [consumeError, setConsumeError] = useState('');
  const [consumeResult, setConsumeResult] = useState(null);

  const loadSummary = useCallback(async (stationId, stationPin) => {
    if (!stationId) return;
    setLoadingSummary(true);
    setError('');
    try {
      setSummary(await getStationSummary(stationId, stationPin));
      return true;
    } catch (err) {
      setSummary(null);
      setError(
        err.message || 'We could not load this station’s summary. Please try again.',
      );
      return false;
    } finally {
      setLoadingSummary(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const list = await getStations();
        if (cancelled) return;
        setStations(list);
        if (list.length) {
          setSelectedId(list[0].id);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err.message ||
              'Station list is unavailable — the dashboard needs the backend running.',
          );
        }
      } finally {
        if (!cancelled) setLoadingStations(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadSummary]);

  function handleStationChange(event) {
    const id = event.target.value;
    setSelectedId(id);
    setConsumeResult(null);
    setConsumeError('');
    if (unlocked) loadSummary(id, pin);
  }

  async function handleConsume(event) {
    event.preventDefault();
    const code = voucherCode.trim().toUpperCase();
    if (!code) {
      setConsumeError('Enter the customer’s voucher code.');
      return;
    }
    setConsuming(true);
    setConsumeError('');
    setConsumeResult(null);
    try {
      const result = await consumeVoucher(code, selectedId || undefined, pin || undefined);
      setConsumeResult(result);
      setVoucherCode('');
      // Refresh the counters so the dashboard reflects the redemption.
      if (selectedId) loadSummary(selectedId, pin || undefined);
    } catch (err) {
      setConsumeError(
        err.message || 'That voucher could not be verified. Please check the code.',
      );
    } finally {
      setConsuming(false);
    }
  }

  async function handleUnlock(event) {
    event.preventDefault();
    if (!selectedId) return;
    setError('');
    const ok = await loadSummary(selectedId, pin || undefined);
    setUnlocked(Boolean(ok));
  }

  const selectedStation = stations.find((s) => s.id === selectedId);

  return (
    <section className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
      <div className="rounded-2xl bg-ink p-6 text-white shadow-card sm:p-8">
        <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-widest text-brand-300">
          <ChartIcon className="h-4 w-4" /> Station dashboard
        </p>
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight">
          Loyalty at your station
        </h1>
        <p className="mt-2 max-w-2xl text-stone-300">
          Track fill-ups and points issued through your station QR, and verify
          customer reward vouchers at the till.
        </p>

        <div className="mt-6 max-w-md">
          <label htmlFor="stationSelect" className="field-label !text-stone-200">
            Station
          </label>
          {loadingStations ? (
            <Spinner label="Loading stations…" />
          ) : stations.length ? (
            <select
              id="stationSelect"
              className="field-input !border-white/20 !bg-white/10 !text-white [&>option]:text-charcoal"
              value={selectedId}
              onChange={handleStationChange}
            >
              {stations.map((station) => (
                <option key={station.id} value={station.id}>
                  {stationLabel(station)} ({station.id})
                </option>
              ))}
            </select>
          ) : (
            <p className="text-sm text-stone-300">
              No stations available. Make sure the backend is running and
              seeded.
            </p>
          )}
          {selectedStation?.address ? (
            <p className="mt-2 text-sm text-stone-400">{selectedStation.address}</p>
          ) : null}
        </div>
      </div>

      <div className="mt-6 space-y-6">
        {!unlocked ? (
          <form onSubmit={handleUnlock} className="card mx-auto max-w-md">
            <h2 className="text-lg font-bold text-charcoal">Station owner access</h2>
            <p className="mt-1 text-sm text-stone-500">
              Enter the station PIN to view fill-ups, points and customer
              transactions. Customers do not need a PIN.
            </p>
            <p className="mt-2 text-xs text-stone-400">
              Demo PIN: 1234
            </p>
            <label htmlFor="stationPin" className="field-label mt-4">
              Station PIN
            </label>
            <input
              id="stationPin"
              type="password"
              inputMode="numeric"
              autoComplete="off"
              className="field-input"
              value={pin}
              onChange={(event) => setPin(event.target.value)}
              placeholder="Enter PIN"
            />
            <button type="submit" className="btn-primary mt-4 w-full" disabled={!selectedId}>
              Unlock station view
            </button>
          </form>
        ) : null}

        <ErrorBanner message={error} title="Station summary unavailable" />

        {loadingSummary && !summary ? (
          <div className="card flex justify-center py-10">
            <Spinner label="Loading station summary…" />
          </div>
        ) : null}

        {summary ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <StatCard
                icon={FuelIcon}
                label="Total fill-ups"
                value={summary.totalFillUps.toLocaleString('en-IN')}
                hint="Recorded via QR scans"
              />
              <StatCard
                icon={ChartIcon}
                label="Total amount"
                value={formatINR(summary.totalAmount)}
                hint="Fuel sold through loyalty scans"
              />
              <StatCard
                icon={StarIcon}
                label="Points issued"
                value={formatPoints(summary.pointsIssued)}
                hint="Credited to drivers"
              />
              <StatCard
                icon={GiftIcon}
                label="Redemptions"
                value={summary.redemptionsCount.toLocaleString('en-IN')}
                hint={`${formatPoints(summary.pointsRedeemed)} redeemed`}
              />
              <StatCard
                icon={TicketIcon}
                label="Vouchers consumed"
                value={summary.vouchersConsumed.toLocaleString('en-IN')}
                hint="Verified at the till"
              />
              <StatCard
                icon={CheckIcon}
                label="Station"
                value={summary.station?.id || selectedId}
                hint={stationLabel(summary.station)}
              />
            </div>

            <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
              {/* Recent transactions */}
              <div className="card overflow-hidden !p-0">
                <div className="px-6 pt-6">
                  <h2 className="text-lg font-bold text-charcoal">
                    Recent transactions
                  </h2>
                  <p className="text-sm text-stone-500">
                    Latest loyalty fill-ups at this station.
                  </p>
                </div>
                {summary.recentTransactions.length ? (
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full min-w-[520px] text-left text-sm">
                      <thead>
                        <tr className="border-y border-stone-100 bg-stone-50 text-xs uppercase tracking-wide text-stone-500">
                          <th scope="col" className="px-6 py-3 font-semibold">Vehicle</th>
                          <th scope="col" className="px-4 py-3 font-semibold">Amount</th>
                          <th scope="col" className="px-4 py-3 font-semibold">Points</th>
                          <th scope="col" className="px-6 py-3 font-semibold">When</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100">
                        {summary.recentTransactions.map((tx, index) => (
                          <tr key={tx.transactionRef || index}>
                            <td className="px-6 py-3.5">
                              <span className="font-semibold text-charcoal">
                                {tx.vehicleNumber || '—'}
                              </span>
                              {tx.customerName ? (
                                <span className="block text-xs text-stone-500">
                                  {tx.customerName}
                                </span>
                              ) : null}
                              {tx.transactionRef ? (
                                <span className="block font-mono text-xs text-stone-400">
                                  {tx.transactionRef}
                                </span>
                              ) : null}
                            </td>
                            <td className="px-4 py-3.5 font-semibold">
                              {formatINR(tx.fillUpAmount)}
                            </td>
                            <td className="px-4 py-3.5 font-semibold text-brand-600">
                              +{formatPoints(tx.pointsEarned)}
                            </td>
                            <td className="px-6 py-3.5 text-stone-600">
                              {formatDateTime(tx.createdAt)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="px-6 py-8 text-center text-sm text-stone-500">
                    No fill-ups recorded at this station yet. Once drivers
                    scan your QR, they’ll appear here.
                  </p>
                )}
              </div>

              {/* Voucher consume */}
              <div className="card h-fit">
                <h2 className="flex items-center gap-2 text-lg font-bold text-charcoal">
                  <TicketIcon className="h-6 w-6 text-brand-600" />
                  Verify a voucher
                </h2>
                <p className="mt-1.5 text-sm text-stone-600">
                  Enter the customer’s voucher code to apply their discount.
                  Each voucher can be consumed once — this cannot be undone.
                </p>
                <form onSubmit={handleConsume} className="mt-4 space-y-3">
                  <div>
                    <label htmlFor="voucherCode" className="field-label">
                      Voucher code
                    </label>
                    <input
                      id="voucherCode"
                      className="field-input font-mono uppercase tracking-wider"
                      placeholder="e.g. FF-XXXX-XXXX"
                      autoComplete="off"
                      autoCapitalize="characters"
                      value={voucherCode}
                      onChange={(e) => setVoucherCode(e.target.value.toUpperCase())}
                    />
                  </div>
                  <ErrorBanner message={consumeError} title="Voucher not accepted" />
                  {consumeResult ? (
                    <SuccessBanner>
                      <span className="flex flex-wrap items-center gap-2">
                        <CheckIcon className="h-5 w-5" />
                        Voucher{' '}
                        <strong className="font-mono">{consumeResult.voucherCode}</strong>{' '}
                        accepted — apply {formatINR(consumeResult.discountValueInr)}{' '}
                        off.
                        <StatusPill status={consumeResult.status} />
                      </span>
                      {consumeResult.vehicleNumber ? (
                        <span className="mt-1 block">
                          Vehicle: {consumeResult.vehicleNumber}
                          {consumeResult.consumedAt
                            ? ` · ${formatDateTime(consumeResult.consumedAt)}`
                            : ''}
                        </span>
                      ) : null}
                    </SuccessBanner>
                  ) : null}
                  <button type="submit" className="btn-primary w-full" disabled={consuming}>
                    {consuming ? (
                      <Spinner label="Verifying…" />
                    ) : (
                      <>
                        <CheckIcon className="h-5 w-5" />
                        Verify &amp; consume voucher
                      </>
                    )}
                  </button>
                </form>
              </div>
            </div>
          </>
        ) : null}
      </div>
    </section>
  );
}
