import { FuelIcon, TicketIcon } from './icons.jsx';
import { StatusPill } from './ui.jsx';
import { formatDateTime, formatINR, formatPoints, toNumber } from '../utils.js';

/** Fill-up history rows (from GET /api/v1/rewards/{vehicle}). */
export function FillUpHistory({ fillUps }) {
  if (!fillUps?.length) {
    return (
      <p className="rounded-2xl bg-stone-50 px-4 py-6 text-center text-sm text-stone-500">
        No fill-ups recorded yet. Scan a station QR after your next fill-up to
        start earning.
      </p>
    );
  }
  return (
    <ul className="divide-y divide-stone-100">
      {fillUps.map((item, index) => (
        <li
          key={item.transactionRef || index}
          className="flex items-center gap-3 py-3.5"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
            <FuelIcon className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-charcoal">
              {item.stationName || item.stationId || 'FuelFlux station'}
            </p>
            <p className="text-xs text-stone-500">
              {formatDateTime(item.createdAt)}
              {item.transactionRef ? ` · Ref ${item.transactionRef}` : ''}
            </p>
          </div>
          <div className="text-right">
            <p className="text-sm font-bold text-charcoal">
              {formatINR(item.fillUpAmount)}
            </p>
            <p className="text-xs font-semibold text-brand-600">
              +{formatPoints(item.pointsEarned)}
              {item.balanceAfter !== undefined && item.balanceAfter !== null
                ? ` · bal ${Math.round(toNumber(item.balanceAfter))}`
                : ''}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Redemption / voucher history rows. */
export function RedemptionHistory({ redemptions }) {
  if (!redemptions?.length) {
    return (
      <p className="rounded-2xl bg-stone-50 px-4 py-6 text-center text-sm text-stone-500">
        No rewards redeemed yet. Reach 150 points to unlock a ₹150 discount
        voucher.
      </p>
    );
  }
  return (
    <ul className="divide-y divide-stone-100">
      {redemptions.map((item, index) => (
        <li
          key={item.voucherCode || index}
          className="flex items-center gap-3 py-3.5"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-charcoal text-brand-400">
            <TicketIcon className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-mono text-sm font-bold tracking-wide text-charcoal">
              {item.voucherCode || 'Voucher'}
            </p>
            <p className="text-xs text-stone-500">
              {formatDateTime(item.createdAt)}
              {item.consumedAt
                ? ` · used ${formatDateTime(item.consumedAt)}`
                : ''}
            </p>
          </div>
          <div className="text-right">
            <p className="text-sm font-bold text-charcoal">
              {formatINR(item.discountValueInr)} off
            </p>
            <div className="mt-1 flex items-center justify-end gap-2">
              <span className="text-xs text-stone-500">
                −{formatPoints(item.pointsDeducted)}
              </span>
              <StatusPill status={item.status} />
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}