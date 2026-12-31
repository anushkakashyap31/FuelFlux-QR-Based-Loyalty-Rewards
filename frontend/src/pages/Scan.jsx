import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { getStations, submitScan } from '../api.js';
import { formatINR, normalizeVehicleNumber, stationLabel } from '../utils.js';
import { ErrorBanner, Spinner } from '../components/ui.jsx';
import { FuelIcon, QrIcon, StarIcon } from '../components/icons.jsx';

export const SCAN_STORAGE_KEY = 'fuelflux:lastScanResult';

const VEHICLE_STATUSES = ['Active', 'Inactive', 'Suspended'];

function validate(values) {
  const errors = {};
  if (!values.stationId) errors.stationId = 'Please choose a station.';
  if (values.customerName.trim().length < 2) {
    errors.customerName = 'Please enter your full name.';
  }
  const vehicle = normalizeVehicleNumber(values.vehicleNumber);
  if (!vehicle) {
    errors.vehicleNumber = 'Please enter your vehicle number.';
  } else if (!/^[A-Z0-9-]{4,20}$/.test(vehicle)) {
    errors.vehicleNumber =
      'Use letters, numbers and hyphens only (e.g. MP09AB1234).';
  }
  if (!VEHICLE_STATUSES.includes(values.vehicleStatus)) {
    errors.vehicleStatus = 'Please select the vehicle status.';
  }
  if (values.address.trim().length < 5) {
    errors.address = 'Please enter your address.';
  }
  const amount = Number(values.fillUpAmount);
  if (!values.fillUpAmount || Number.isNaN(amount) || amount <= 0) {
    errors.fillUpAmount = 'Enter the fill-up amount in rupees.';
  } else if (amount > 100000) {
    errors.fillUpAmount = 'That amount looks too large — please check it.';
  }
  return errors;
}

export default function Scan() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const stationParam = searchParams.get('station') || '';

  const [stations, setStations] = useState([]);
  const [stationsError, setStationsError] = useState('');
  const [values, setValues] = useState({
    stationId: stationParam,
    customerName: '',
    vehicleNumber: '',
    vehicleStatus: 'Active',
    address: '',
    fillUpAmount: '',
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Idempotency: one key per distinct submission. Retrying the exact same
  // submit (double-tap, network retry) reuses the key so points are never
  // credited twice; editing any field generates a fresh key.
  const idempotencyRef = useRef({ key: null, fingerprint: null });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const list = await getStations();
        if (cancelled) return;
        setStations(list);
        // Pre-select the first station only when the QR didn't specify one.
        if (!stationParam && list.length) {
          setValues((v) => ({ ...v, stationId: v.stationId || list[0].id }));
        }
      } catch (err) {
        if (!cancelled) {
          setStationsError(
            err.message ||
              'We could not load the station list. If you scanned a station QR, your station is already set below.',
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [stationParam]);

  const lockedStation = stations.find((s) => s.id === stationParam);
  const selectedStation = stations.find((s) => s.id === values.stationId);

  const amount = Number(values.fillUpAmount);
  const previewPoints =
    Number.isFinite(amount) && amount > 0 ? Math.floor(amount * 0.1) : 0;

  const fingerprint = useMemo(
    () =>
      JSON.stringify({
        station_id: values.stationId,
        customer_name: values.customerName.trim(),
        vehicle_number: normalizeVehicleNumber(values.vehicleNumber),
        vehicle_status: values.vehicleStatus,
        address: values.address.trim(),
        fill_up_amount: amount,
      }),
    [values, amount],
  );

  function update(field, value) {
    setValues((v) => ({ ...v, [field]: value }));
    setFieldErrors((e) => ({ ...e, [field]: undefined }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const errors = validate(values);
    setFieldErrors(errors);
    if (Object.keys(errors).length) {
      setSubmitError('Please fix the highlighted fields and try again.');
      return;
    }
    setSubmitError('');
    setSubmitting(true);

    if (
      !idempotencyRef.current.key ||
      idempotencyRef.current.fingerprint !== fingerprint
    ) {
      idempotencyRef.current = {
        key:
          typeof crypto !== 'undefined' && crypto.randomUUID
            ? crypto.randomUUID()
            : `scan-${Date.now()}-${Math.random().toString(16).slice(2)}`,
        fingerprint,
      };
    }

    try {
      const result = await submitScan(
        {
          customer_name: values.customerName.trim(),
          vehicle_number: normalizeVehicleNumber(values.vehicleNumber),
          vehicle_status: values.vehicleStatus,
          address: values.address.trim(),
          fill_up_amount: amount,
          station_id: values.stationId,
        },
        idempotencyRef.current.key,
      );
      const enriched = {
        ...result,
        station:
          result.station ||
          (selectedStation
            ? { ...selectedStation }
            : { id: values.stationId, name: values.stationId }),
      };
      try {
        sessionStorage.setItem(SCAN_STORAGE_KEY, JSON.stringify(enriched));
      } catch {
        /* router state still carries the result */
      }
      navigate('/success', { state: { result: enriched } });
    } catch (err) {
      // Keep the same idempotency key: pressing submit again with the same
      // details safely retries instead of double-crediting.
      setSubmitError(
        err.message || 'We could not record your fill-up. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
      <div className="rounded-2xl bg-ink p-6 text-white shadow-card sm:p-8">
        <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-widest text-brand-300">
          <QrIcon className="h-4 w-4" /> Scan &amp; earn
        </p>
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight">
          Record your fill-up
        </h1>
        <p className="mt-2 text-stone-300">
          Tell us about this fill-up and we’ll credit points to your vehicle
          right away — ₹10 spent earns 1 point.
        </p>
        {stationParam ? (
          <p className="mt-4 inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2.5 text-sm font-semibold">
            <FuelIcon className="h-5 w-5 text-brand-400" />
            {lockedStation
              ? stationLabel(lockedStation)
              : `Station ${stationParam}`}
          </p>
        ) : null}
      </div>

      <form onSubmit={handleSubmit} noValidate className="card mt-6 space-y-5">
        <ErrorBanner message={submitError} title="Could not record fill-up" />
        {!stationParam && stationsError ? (
          <ErrorBanner title="Stations unavailable" message={stationsError} />
        ) : null}

        {/* Station */}
        <div>
          <label htmlFor="station" className="field-label">
            Station
          </label>
          {stationParam ? (
            <>
              <input
                id="station"
                className="field-input"
                value={
                  lockedStation
                    ? `${stationLabel(lockedStation)} (${stationParam})`
                    : stationParam
                }
                readOnly
                aria-readonly="true"
              />
              <p className="mt-1.5 text-sm text-stone-500">
                Set from the QR code you scanned.
              </p>
            </>
          ) : (
            <select
              id="station"
              className="field-input"
              value={values.stationId}
              onChange={(e) => update('stationId', e.target.value)}
              aria-invalid={Boolean(fieldErrors.stationId)}
            >
              <option value="">Select a station…</option>
              {stations.map((station) => (
                <option key={station.id} value={station.id}>
                  {stationLabel(station)} ({station.id})
                </option>
              ))}
            </select>
          )}
          {fieldErrors.stationId ? (
            <p className="field-error">{fieldErrors.stationId}</p>
          ) : null}
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="customerName" className="field-label">
              Your name
            </label>
            <input
              id="customerName"
              className="field-input"
              autoComplete="name"
              placeholder="e.g. Anushka Kashyap"
              value={values.customerName}
              onChange={(e) => update('customerName', e.target.value)}
              aria-invalid={Boolean(fieldErrors.customerName)}
            />
            {fieldErrors.customerName ? (
              <p className="field-error">{fieldErrors.customerName}</p>
            ) : null}
          </div>

          <div>
            <label htmlFor="vehicleNumber" className="field-label">
              Vehicle number
            </label>
            <input
              id="vehicleNumber"
              className="field-input uppercase"
              autoComplete="off"
              autoCapitalize="characters"
              placeholder="MP09AB1234"
              value={values.vehicleNumber}
              onChange={(e) =>
                update('vehicleNumber', e.target.value.toUpperCase())
              }
              aria-invalid={Boolean(fieldErrors.vehicleNumber)}
            />
            {fieldErrors.vehicleNumber ? (
              <p className="field-error">{fieldErrors.vehicleNumber}</p>
            ) : (
              <p className="mt-1.5 text-sm text-stone-500">
                Points are saved against this number.
              </p>
            )}
          </div>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="vehicleStatus" className="field-label">
              Vehicle status
            </label>
            <select
              id="vehicleStatus"
              className="field-input"
              value={values.vehicleStatus}
              onChange={(e) => update('vehicleStatus', e.target.value)}
              aria-invalid={Boolean(fieldErrors.vehicleStatus)}
            >
              {VEHICLE_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
            {fieldErrors.vehicleStatus ? (
              <p className="field-error">{fieldErrors.vehicleStatus}</p>
            ) : null}
          </div>

          <div>
            <label htmlFor="fillUpAmount" className="field-label">
              Fill-up amount (₹)
            </label>
            <input
              id="fillUpAmount"
              className="field-input"
              type="number"
              inputMode="decimal"
              min="1"
              step="0.01"
              placeholder="1500"
              value={values.fillUpAmount}
              onChange={(e) => update('fillUpAmount', e.target.value)}
              aria-invalid={Boolean(fieldErrors.fillUpAmount)}
            />
            {fieldErrors.fillUpAmount ? (
              <p className="field-error">{fieldErrors.fillUpAmount}</p>
            ) : null}
          </div>
        </div>

        <div>
          <label htmlFor="address" className="field-label">
            Address
          </label>
          <textarea
            id="address"
            className="field-input"
            rows="2"
            autoComplete="street-address"
            placeholder="House / street, area, city"
            value={values.address}
            onChange={(e) => update('address', e.target.value)}
            aria-invalid={Boolean(fieldErrors.address)}
          />
          {fieldErrors.address ? (
            <p className="field-error">{fieldErrors.address}</p>
          ) : null}
        </div>

        {/* Live points preview */}
        <div
          aria-live="polite"
          className="flex items-center justify-between gap-4 rounded-2xl bg-brand-50 px-5 py-4"
        >
          <p className="flex items-center gap-2 text-sm font-semibold text-charcoal">
            <StarIcon className="h-5 w-5 text-brand-600" />
            You’ll earn about
          </p>
          <p className="text-right">
            <span className="text-2xl font-extrabold text-brand-600">
              {previewPoints} pts
            </span>
            <span className="block text-xs text-stone-500">
              {amount > 0
                ? `on ${formatINR(amount)} · default rate ₹10 = 1 pt`
                : 'default rate ₹10 = 1 pt'}
            </span>
          </p>
        </div>

        <button type="submit" className="btn-primary w-full" disabled={submitting}>
          {submitting ? (
            <Spinner label="Crediting your points…" />
          ) : (
            <>
              <QrIcon className="h-5 w-5" />
              Earn my points
            </>
          )}
        </button>
        <p className="text-center text-sm text-stone-500">
          Already earned points?{' '}
          <Link to="/lookup" className="font-semibold text-brand-600 hover:underline">
            Check your balance
          </Link>
        </p>
      </form>
    </section>
  );
}