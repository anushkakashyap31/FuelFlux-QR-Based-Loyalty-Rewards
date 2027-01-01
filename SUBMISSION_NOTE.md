# Submission Note - FuelFlux QR Loyalty & Rewards

GitHub repository: https://github.com/anushkakashyap31/FuelFlux-QR-Based-Loyalty-Rewards
Live AWS deployment: http://65.1.249.98
API documentation: http://65.1.249.98/docs
Station view demo PIN: 1234

## What I built

A standalone QR-based fuel loyalty and rewards module. A customer scans
the station QR after a fill-up, submits a short form, earns points
(1 point per ₹10), and at 150 points redeems a single-use ₹150 voucher.
Extra points roll over after redemption. Customers see the stations and
only their own vehicle's information; information for all vehicles is
visible only to the pump owner behind a station PIN.

## Try it in 5 minutes

1. Open the live link and scan the station QR (or open the scan form).
2. Vehicle MP09AB1234 already has 120 points. Submit a ₹300 fill-up.
3. Balance becomes 150 and the reward unlocks.
4. Redeem to get the ₹150 voucher. In My rewards history the code is
   masked; the full code appears only on the redeem ticket.
5. Open the Station view and enter PIN 1234. Consume the voucher.
   Using it again is rejected, and without the PIN the station data
   and consume action are blocked.

## Design decisions

- Vehicle number is the customer identity, normalized to uppercase
  without spaces or hyphens, so returning vehicles update one profile.
- Reward rules (earn rate, threshold, discount) come from environment
  variables, so FuelFlux can change them without code changes.
- The scan API requires an Idempotency-Key, preventing double point
  credits on double submissions and retries.
- Redemption is atomic, vouchers are single-use, and row-level locking
  on PostgreSQL protects concurrent scans, redemptions and consumption.
- A suspended/inactive vehicle cannot reactivate itself through the
  form; the stored vehicle status wins.
- Station summary and voucher consumption require a station PIN, so
  all-vehicle data stays with the pump owner.
- Every earn/redeem is stored in a transaction ledger for audit.
- PostgreSQL is used on AWS and SQLite locally, switched by DATABASE_URL.

## Assumptions

- The three stations and demo vehicle are seed data for testing; in
  production stations would come from FuelFlux's own database.
- Fill-up amount is entered by the customer in this module; in
  production it should be verified against POS/payment records.

## Known limitations

- No customer OTP login yet; voucher codes are masked in history and
  production should add OTP/account authentication.
- Row locking applies on PostgreSQL only; concurrency is covered by
  design and sequential tests, not automated concurrency tests.
- The demo runs over HTTP, so please use sample data only.

## Deliverables

- Source code with staged Git history
- README with setup and integration notes
- Postman collection and OpenAPI documentation
- Database migration (Alembic) and seed data
- 31 backend tests covering points, returning vehicles, threshold,
  idempotency, double-redemption prevention, voucher masking and PIN
- Docker, GitHub Actions CI and AWS EC2 deployment
