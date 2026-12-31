import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { DOCS_URL, getStationQr, getStations } from '../api.js';
import { stationLabel } from '../utils.js';
import { ErrorBanner, Spinner } from '../components/ui.jsx';
import {
  ArrowRightIcon,
  CarIcon,
  ChartIcon,
  FuelIcon,
  GiftIcon,
  QrIcon,
  StarIcon,
} from '../components/icons.jsx';

const STEPS = [
  {
    icon: FuelIcon,
    title: '1. Fill up as usual',
    text: 'Fuel up at any participating FuelFlux station — no app download, no card to carry.',
  },
  {
    icon: QrIcon,
    title: '2. Scan the station QR',
    text: 'Scan the QR code at the pump, enter your vehicle number and fill-up amount, and your points are credited instantly.',
  },
  {
    icon: GiftIcon,
    title: '3. Redeem your reward',
    text: 'Reach 150 points and redeem them for a ₹150 discount voucher to use on your next visit.',
  },
];

export default function Home() {
  const [stations, setStations] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [qr, setQr] = useState(null);
  const [stationsError, setStationsError] = useState('');
  const [qrError, setQrError] = useState('');
  const [loadingStations, setLoadingStations] = useState(true);
  const [loadingQr, setLoadingQr] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const list = await getStations();
        if (cancelled) return;
        const active = list.filter((s) => s.isActive);
        setStations(active.length ? active : list);
        if (list.length) setSelectedId((active[0] || list[0]).id);
      } catch (err) {
        if (!cancelled) {
          setStationsError(
            err.message ||
              'Station list is unavailable right now. You can still open the scan form from the QR code at the station.',
          );
        }
      } finally {
        if (!cancelled) setLoadingStations(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    let cancelled = false;
    setLoadingQr(true);
    setQrError('');
    (async () => {
      try {
        const result = await getStationQr(selectedId);
        if (!cancelled) setQr(result);
      } catch (err) {
        if (!cancelled) {
          setQr(null);
          setQrError(
            err.message ||
              'We could not load this station’s QR code right now. Please try again shortly.',
          );
        }
      } finally {
        if (!cancelled) setLoadingQr(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  const selectedStation = stations.find((s) => s.id === selectedId);
  const scanPath = selectedId
    ? `/scan?station=${encodeURIComponent(selectedId)}`
    : '/scan';

  return (
    <>
      {/* ---------------------------------------------------------- Hero */}
      <section className="bg-ink text-white">
        <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[1.15fr_0.85fr] lg:py-20">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-widest text-brand-300">
              <StarIcon className="h-4 w-4" />
              Loyalty that pays you back
            </p>
            <h1 className="mt-5 text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">
              Every fill-up earns.
              <span className="block text-brand-500">Every point counts.</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg text-stone-300">
              Scan the QR code at a FuelFlux station after you fill up and earn
              points on every rupee — then turn them into real fuel discounts.
              No app, no card, just your vehicle number.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to={scanPath} className="btn-primary">
                <QrIcon className="h-5 w-5" />
                Scan &amp; earn points
              </Link>
              <Link
                to="/lookup"
                className="btn-outline !border-white/25 !bg-transparent !text-white hover:!border-brand-400 hover:!text-brand-300"
              >
                Check my rewards
                <ArrowRightIcon className="h-4 w-4" />
              </Link>
            </div>
            <dl className="mt-10 grid max-w-lg grid-cols-3 gap-4 text-center sm:text-left">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-stone-400">
                  Earn rate
                </dt>
                <dd className="mt-1 text-xl font-bold">₹10 = 1 pt</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-stone-400">
                  Reward
                </dt>
                <dd className="mt-1 text-xl font-bold">150 pts</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-stone-400">
                  You save
                </dt>
                <dd className="mt-1 text-xl font-bold text-brand-400">₹150 off</dd>
              </div>
            </dl>
          </div>

          {/* Sample station QR */}
          <div className="card !bg-charcoal text-white ring-1 ring-white/10">
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <QrIcon className="h-6 w-6 text-brand-400" />
              Try a station QR
            </h2>
            <p className="mt-1.5 text-sm text-stone-300">
              This is the code drivers scan at the pump. Pick a station to see
              its live QR.
            </p>

            <label htmlFor="home-station" className="field-label mt-5 !text-stone-200">
              Station
            </label>
            {loadingStations ? (
              <Spinner label="Loading stations…" />
            ) : stations.length ? (
              <select
                id="home-station"
                className="field-input !border-white/20 !bg-ink !text-white"
                value={selectedId}
                onChange={(e) => setSelectedId(e.target.value)}
              >
                {stations.map((station) => (
                  <option key={station.id} value={station.id}>
                    {stationLabel(station)} ({station.id})
                  </option>
                ))}
              </select>
            ) : (
              <div className="space-y-3">
                <ErrorBanner
                  title="Stations unavailable"
                  message={
                    stationsError ||
                    'No stations are available right now. If you are at a station, scan the QR code displayed at the pump instead.'
                  }
                />
                <Link to="/scan" className="btn-primary w-full">
                  Open the scan form
                </Link>
              </div>
            )}

            {stations.length > 0 && (
              <div className="mt-5 flex flex-col items-center">
                {loadingQr ? (
                  <div className="flex h-56 w-56 items-center justify-center rounded-2xl bg-white/5">
                    <Spinner label="Loading QR…" />
                  </div>
                ) : qr?.qrCodeDataUri ? (
                  <img
                    src={qr.qrCodeDataUri}
                    alt={`QR code for ${stationLabel(qr.station || selectedStation)} — scan to earn loyalty points`}
                    className="h-56 w-56 rounded-2xl bg-white p-3"
                    width="224"
                    height="224"
                  />
                ) : (
                  <div className="w-full">
                    <ErrorBanner
                      title="QR code unavailable"
                      message={
                        qrError ||
                        'The QR code could not be loaded. You can still open the scan form below.'
                      }
                    />
                  </div>
                )}
                <p className="mt-3 text-center text-sm text-stone-300">
                  {selectedStation
                    ? `${stationLabel(selectedStation)}${selectedStation.address ? ` · ${selectedStation.address}` : ''}`
                    : ''}
                </p>
                <Link to={scanPath} className="btn-primary mt-4 w-full">
                  Open scan form
                  <ArrowRightIcon className="h-4 w-4" />
                </Link>
                {qr?.formUrl ? (
                  <p className="mt-3 break-all text-center text-xs text-stone-500">
                    QR opens: {qr.formUrl}
                  </p>
                ) : null}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* -------------------------------------------------- How it works */}
      <section className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6">
        <h2 className="text-3xl font-extrabold tracking-tight text-charcoal">
          How it works
        </h2>
        <p className="mt-2 max-w-2xl text-stone-600">
          Built for drivers: three quick steps at the pump, points credited
          against your vehicle number, rewards you can actually use.
        </p>
        <div className="mt-8 grid gap-5 md:grid-cols-3">
          {STEPS.map((step) => (
            <article key={step.title} className="card">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
                <step.icon className="h-6 w-6" />
              </span>
              <h3 className="mt-4 text-lg font-bold text-charcoal">{step.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-stone-600">
                {step.text}
              </p>
            </article>
          ))}
        </div>

        {/* ------------------------------------------------ Reward rules */}
        <div className="mt-10 grid gap-5 md:grid-cols-2">
          <article className="rounded-2xl bg-charcoal p-6 text-white shadow-card">
            <p className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-brand-300">
              <StarIcon className="h-5 w-5" /> Earning points
            </p>
            <p className="mt-3 text-3xl font-extrabold">
              ₹10 spent = <span className="text-brand-400">1 point</span>
            </p>
            <p className="mt-2 text-sm text-stone-300">
              A ₹1,500 fill-up earns 150 points in one go. Points are tracked
              per vehicle number, so every driver of the vehicle contributes
              to the same balance.
            </p>
          </article>
          <article className="rounded-2xl bg-gradient-to-br from-brand-500 to-flux p-6 text-white shadow-glow">
            <p className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-brand-100">
              <GiftIcon className="h-5 w-5" /> Redeeming rewards
            </p>
            <p className="mt-3 text-3xl font-extrabold">
              150 points = ₹150 off
            </p>
            <p className="mt-2 text-sm text-brand-50">
              Redeem in one tap to get a voucher code, then show it at the
              station on your next visit. Leftover points stay in your
              balance for the next reward.
            </p>
          </article>
        </div>

        {/* --------------------------------------------------- Quick links */}
        <div className="mt-10 grid gap-5 sm:grid-cols-3">
          <Link to="/lookup" className="card group transition hover:ring-2 hover:ring-brand-300">
            <CarIcon className="h-7 w-7 text-brand-600" />
            <h3 className="mt-3 font-bold text-charcoal">My Rewards</h3>
            <p className="mt-1 text-sm text-stone-600">
              Enter your vehicle number to see your balance, progress and
              history.
            </p>
            <span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-brand-600">
              Look up <ArrowRightIcon className="h-4 w-4" />
            </span>
          </Link>
          <Link to="/station" className="card group transition hover:ring-2 hover:ring-brand-300">
            <ChartIcon className="h-7 w-7 text-brand-600" />
            <h3 className="mt-3 font-bold text-charcoal">Station dashboard</h3>
            <p className="mt-1 text-sm text-stone-600">
              For station teams: today’s fill-ups, points issued and voucher
              redemption.
            </p>
            <span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-brand-600">
              Open dashboard <ArrowRightIcon className="h-4 w-4" />
            </span>
          </Link>
          <a
            href={DOCS_URL}
            target="_blank"
            rel="noreferrer"
            className="card group transition hover:ring-2 hover:ring-brand-300"
          >
            <QrIcon className="h-7 w-7 text-brand-600" />
            <h3 className="mt-3 font-bold text-charcoal">API documentation</h3>
            <p className="mt-1 text-sm text-stone-600">
              Explore the loyalty API — stations, QR codes, points and
              vouchers.
            </p>
            <span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-brand-600">
              View docs <ArrowRightIcon className="h-4 w-4" />
            </span>
          </a>
        </div>
      </section>
    </>
  );
}