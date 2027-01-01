// API client for the FuelFlux QR Loyalty backend.
//
// Base URL comes from VITE_API_BASE_URL. Empty (the default) means
// same-origin: in development Vite proxies /api to http://localhost:8000,
// and in production the frontend is served alongside the API.
//
// Responses are normalised defensively — list payloads may arrive wrapped
// or bare, and amounts may be numbers or numeric strings — so the pages
// can rely on one predictable shape.

import { pick, toNumber } from './utils.js';

export const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
export const DOCS_URL = `${API_BASE}/docs`;

export class ApiError extends Error {
  constructor(message, { code, status } = {}) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
  }
}

async function request(path, { method = 'GET', body, headers } = {}) {
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(
      'We could not reach the FuelFlux server. Check your connection and try again.',
      { code: 'NETWORK_ERROR' },
    );
  }

  let data = null;
  const text = await response.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    // Backend error shape: { error: { code, message } }
    const message =
      pick(data?.error, 'message') ||
      pick(data, 'message', 'detail') ||
      `Something went wrong (HTTP ${response.status}). Please try again.`;
    throw new ApiError(message, {
      code: pick(data?.error, 'code') || 'HTTP_ERROR',
      status: response.status,
    });
  }

  // Unwrap a possible { data: ... } envelope.
  if (data && typeof data === 'object' && !Array.isArray(data) && 'data' in data) {
    return data.data;
  }
  return data;
}

/* ------------------------------------------------------------------ */
/* Normalisers                                                         */
/* ------------------------------------------------------------------ */

export function normalizeStation(raw) {
  if (!raw || typeof raw !== 'object') return null;
  return {
    id: String(pick(raw, 'id', 'station_id', 'code') ?? ''),
    name: pick(raw, 'name', 'station_name') || 'FuelFlux station',
    city: pick(raw, 'city') || '',
    address: pick(raw, 'address') || '',
    isActive: pick(raw, 'is_active', 'active') !== false,
  };
}

export function normalizeReward(raw, pointsBalance) {
  const reward = raw && typeof raw === 'object' ? raw : {};
  const threshold = toNumber(pick(reward, 'threshold_points', 'threshold'), 150);
  const balance = toNumber(
    pick(reward, 'points_balance', 'balance') ?? pointsBalance,
  );
  const pointsToNext = pick(reward, 'points_to_next_reward', 'points_to_next');
  const progress = pick(reward, 'progress_percent', 'progress');
  const eligible =
    pick(reward, 'eligible_to_redeem', 'eligible') ??
    (threshold > 0 && balance >= threshold);

  return {
    thresholdPoints: threshold,
    discountValueInr: toNumber(
      pick(reward, 'discount_value_inr', 'discount_value', 'discount_inr'),
      150,
    ),
    pointsToNextReward:
      pointsToNext !== undefined
        ? toNumber(pointsToNext)
        : Math.max(threshold - balance, 0),
    progressPercent:
      progress !== undefined
        ? Math.min(Math.max(toNumber(progress), 0), 100)
        : threshold > 0
          ? Math.min(Math.round((balance / threshold) * 100), 100)
          : 0,
    rewardUnlocked: Boolean(pick(reward, 'reward_unlocked', 'unlocked') ?? eligible),
    eligibleToRedeem: Boolean(eligible),
  };
}

export function normalizeVehicle(raw) {
  const vehicle = raw && typeof raw === 'object' ? raw : {};
  return {
    vehicleNumber: pick(vehicle, 'vehicle_number', 'number') || '',
    customerName: pick(vehicle, 'customer_name', 'name') || '',
    vehicleStatus: pick(vehicle, 'vehicle_status', 'status') || '',
    address: pick(vehicle, 'address') || '',
    pointsBalance: toNumber(
      pick(vehicle, 'points_balance', 'balance', 'remaining_points_balance'),
    ),
  };
}

/* ------------------------------------------------------------------ */
/* Endpoints                                                           */
/* ------------------------------------------------------------------ */

/** GET /api/v1/stations -> Station[] */
export async function getStations() {
  const data = await request('/api/v1/stations');
  const list = Array.isArray(data) ? data : data?.stations || data?.items || [];
  return list.map(normalizeStation).filter((s) => s && s.id);
}

/** GET /api/v1/rewards/qr/{stationId} -> { station, formUrl, qrCodeDataUri } */
export async function getStationQr(stationId) {
  const data = await request(
    `/api/v1/rewards/qr/${encodeURIComponent(stationId)}`,
  );
  return {
    station: normalizeStation(data?.station) || { id: stationId, name: stationId },
    formUrl: pick(data, 'form_url', 'scan_url', 'url') || '',
    qrCodeDataUri:
      pick(data, 'qr_code_data_uri', 'qr_data_uri', 'qr_code', 'qr_image') || '',
  };
}

/**
 * POST /api/v1/rewards/scan
 * The Idempotency-Key makes a retried submit (double-tap, flaky network)
 * return the original result instead of crediting points twice.
 */
export async function submitScan(payload, idempotencyKey) {
  const data = await request('/api/v1/rewards/scan', {
    method: 'POST',
    body: payload,
    headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {},
  });
  const vehicle = normalizeVehicle(data?.vehicle);
  return {
    transactionRef: pick(data, 'transaction_ref', 'reference', 'id') || '',
    station: normalizeStation(data?.station),
    vehicle,
    pointsEarned: toNumber(pick(data, 'points_earned', 'points')),
    fillUpAmount: toNumber(pick(data, 'fill_up_amount', 'amount')),
    reward: normalizeReward(data?.reward, vehicle.pointsBalance),
    raw: data,
  };
}

/** GET /api/v1/rewards/{vehicleNumber} -> profile + reward + history */
export async function getRewards(vehicleNumber) {
  const data = await request(
    `/api/v1/rewards/${encodeURIComponent(vehicleNumber)}`,
  );
  const vehicle = normalizeVehicle(data?.vehicle || data);
  const history = data?.history || {};
  const fillUps = (history.fill_ups || data?.fill_ups || []).map((item) => ({
    transactionRef: pick(item, 'transaction_ref', 'reference', 'id') || '',
    stationId: pick(item, 'station_id', 'station') || '',
    stationName: pick(item, 'station_name') || '',
    fillUpAmount: toNumber(pick(item, 'fill_up_amount', 'amount')),
    pointsEarned: toNumber(pick(item, 'points_earned', 'points')),
    balanceAfter: pick(item, 'balance_after', 'points_balance'),
    createdAt: pick(item, 'created_at', 'timestamp'),
  }));
  const redemptions = (history.redemptions || data?.redemptions || []).map(
    (item) => ({
      voucherCode: pick(item, 'voucher_code', 'code') || '',
      pointsDeducted: toNumber(pick(item, 'points_deducted', 'points')),
      discountValueInr: toNumber(
        pick(item, 'discount_value_inr', 'discount_value'),
        150,
      ),
      status: pick(item, 'status') || '',
      createdAt: pick(item, 'created_at', 'timestamp'),
      consumedAt: pick(item, 'consumed_at'),
    }),
  );
  return {
    vehicle,
    reward: normalizeReward(data?.reward, vehicle.pointsBalance),
    history: { fillUps, redemptions },
  };
}

/** POST /api/v1/rewards/redeem -> voucher details */
export async function redeemReward({ vehicleNumber, stationId }) {
  const body = { vehicle_number: vehicleNumber };
  if (stationId) body.station_id = stationId;
  const data = await request('/api/v1/rewards/redeem', {
    method: 'POST',
    body,
  });
  const vehicle = data?.vehicle ? normalizeVehicle(data.vehicle) : null;
  const remaining = pick(
    data,
    'remaining_points_balance',
    'points_balance',
    'balance_after',
  );
  const pointsBalance =
    remaining !== undefined ? toNumber(remaining) : vehicle?.pointsBalance ?? 0;
  return {
    voucherCode: pick(data, 'voucher_code', 'code') || '',
    discountValueInr: toNumber(
      pick(data, 'discount_value_inr', 'discount_value'),
      150,
    ),
    pointsDeducted: toNumber(pick(data, 'points_deducted', 'points'), 150),
    remainingPointsBalance: pointsBalance,
    vehicleNumber:
      pick(data, 'vehicle_number') || vehicle?.vehicleNumber || vehicleNumber,
    station: normalizeStation(data?.station),
    reward: normalizeReward(data?.reward, pointsBalance),
    createdAt: pick(data, 'created_at', 'timestamp'),
    status: pick(data, 'status') || 'ISSUED',
  };
}

/** POST /api/v1/rewards/vouchers/{code}/consume */
export async function consumeVoucher(code, stationId, stationPin) {
  const body = {};
  if (stationId) body.station_id = stationId;
  const data = await request(
    `/api/v1/rewards/vouchers/${encodeURIComponent(code)}/consume`,
    { method: 'POST', body, headers: stationPin ? { 'X-Station-PIN': stationPin } : {} },
  );
  const voucher = data?.voucher && typeof data.voucher === 'object' ? data.voucher : data;
  return {
    voucherCode: pick(voucher, 'voucher_code', 'code') || code,
    discountValueInr: toNumber(
      pick(voucher, 'discount_value_inr', 'discount_value'),
      150,
    ),
    pointsDeducted: toNumber(pick(voucher, 'points_deducted', 'points')),
    status: pick(voucher, 'status') || 'CONSUMED',
    vehicleNumber: pick(voucher, 'vehicle_number') || '',
    station: normalizeStation(data?.station || voucher?.station),
    createdAt: pick(voucher, 'created_at'),
    consumedAt: pick(voucher, 'consumed_at', 'consumedAt'),
  };
}

/** GET /api/v1/stations/{stationId}/summary */
export async function getStationSummary(stationId, stationPin) {
  const data = await request(
    `/api/v1/stations/${encodeURIComponent(stationId)}/summary`,
    { headers: stationPin ? { 'X-Station-PIN': stationPin } : {} },
  );
  const recent = data?.recent_transactions || data?.recent || [];
  return {
    station: normalizeStation(data?.station) || { id: stationId, name: stationId },
    totalFillUps: toNumber(pick(data, 'total_fill_ups', 'fill_ups_count')),
    totalAmount: toNumber(pick(data, 'total_amount', 'total_fill_up_amount')),
    pointsIssued: toNumber(pick(data, 'points_issued', 'total_points_issued')),
    redemptionsCount: toNumber(
      pick(data, 'redemptions_count', 'total_redemptions'),
    ),
    pointsRedeemed: toNumber(pick(data, 'points_redeemed')),
    vouchersConsumed: toNumber(pick(data, 'vouchers_consumed')),
    recentTransactions: recent.map((item) => ({
      transactionRef: pick(item, 'transaction_ref', 'reference', 'id') || '',
      vehicleNumber: pick(item, 'vehicle_number') || '',
      customerName: pick(item, 'customer_name', 'name') || '',
      fillUpAmount: toNumber(pick(item, 'fill_up_amount', 'amount')),
      pointsEarned: toNumber(pick(item, 'points_earned', 'points')),
      balanceAfter: pick(item, 'balance_after', 'points_balance'),
      createdAt: pick(item, 'created_at', 'timestamp'),
    })),
  };
}
