import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { DOCS_URL } from '../api.js';
import { FuelIcon } from './icons.jsx';

const NAV = [
  { to: '/', label: 'Home', end: true },
  { to: '/scan', label: 'Scan & Earn' },
  { to: '/lookup', label: 'My Rewards' },
  { to: '/station', label: 'Station' },
];

export function Wordmark({ dark = true }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-500 text-white shadow-glow">
        <FuelIcon className="h-5 w-5" />
      </span>
      <span className="leading-tight">
        <span
          className={`block text-lg font-extrabold tracking-tight ${dark ? 'text-white' : 'text-charcoal'}`}
        >
          Fuel<span className="text-brand-500">Flux</span>
        </span>
        <span
          className={`block text-[11px] font-semibold uppercase tracking-widest ${dark ? 'text-stone-400' : 'text-stone-500'}`}
        >
          QR Loyalty &amp; Rewards
        </span>
      </span>
    </span>
  );
}

export default function Layout() {
  const location = useLocation();

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 bg-ink/95 shadow-lg backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3 sm:px-6">
          <Link to="/" aria-label="FuelFlux QR Loyalty and Rewards — home">
            <Wordmark />
          </Link>
          <nav aria-label="Primary" className="flex flex-wrap items-center gap-1">
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `rounded-full px-3.5 py-2 text-sm font-semibold transition sm:px-4 ${
                    isActive
                      ? 'bg-brand-500 text-white shadow-glow'
                      : 'text-stone-300 hover:bg-white/10 hover:text-white'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      {/* key on pathname re-runs the progress animation per page */}
      <main key={location.pathname} className="flex-1">
        <Outlet />
      </main>

      <footer className="bg-ink text-stone-400">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-10 sm:px-6 md:flex-row md:items-start md:justify-between">
          <div>
            <Wordmark />
            <p className="mt-3 max-w-sm text-sm">
              Scan the station QR after every fill-up, earn points on every
              rupee, and turn them into fuel discounts.
            </p>
          </div>
          <nav aria-label="Footer" className="flex flex-col gap-2 text-sm">
            <Link className="hover:text-brand-400" to="/scan">
              Scan &amp; earn points
            </Link>
            <Link className="hover:text-brand-400" to="/lookup">
              Check my rewards
            </Link>
            <Link className="hover:text-brand-400" to="/station">
              Station dashboard
            </Link>
            <a
              className="hover:text-brand-400"
              href={DOCS_URL}
              target="_blank"
              rel="noreferrer"
            >
              API documentation
            </a>
          </nav>
        </div>
        <div className="border-t border-white/10">
          <p className="mx-auto w-full max-w-6xl px-4 py-4 text-xs text-stone-500 sm:px-6">
            FuelFlux QR Loyalty &amp; Rewards · ₹10 spent = 1 point · 150
            points = ₹150 off
          </p>
        </div>
      </footer>
    </div>
  );
}