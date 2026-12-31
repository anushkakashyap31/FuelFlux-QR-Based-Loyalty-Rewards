# Submission Note - FuelFlux QR Loyalty & Rewards

GitHub repository: https://github.com/anushkakashyap31/FuelFlux-QR-Based-Loyalty-Rewards
Live AWS deployment: http://65.1.249.98
API documentation: http://65.1.249.98/docs

## What I built

A standalone QR-based fuel loyalty and rewards module. A customer scans
the station QR after a fill-up, submits a short form, earns points
(1 point per ₹10), and at 150 points redeems a single-use ₹150 voucher.
Extra points roll over after redemption.

## Try a demo

1. Open the live link and scan the station QR (or open the scan form).
2. Vehicle MP09AB1234 already has 120 points. Submit a ₹300 fill-up.
3. Balance becomes 150 and the reward unlocks.
4. Redeem to get the ₹150 voucher.
5. In the Station view, consume the voucher. Using it again is rejected.

## Design decisions

- Vehicle number is the customer identity, normalized to uppercase
  without spaces or hyphens, so returning vehicles update one profile.
- Reward rules (earn rate, threshold, discount) come from environment
  variables, so FuelFlux can change them without code changes.
- Idempotency keys prevent double point credits on double submissions.
- Redemption is atomic and vouchers are single-use, so a reward cannot
  be spent twice.
- Every earn/redeem is stored in a transaction ledger for audit.
- PostgreSQL is used on AWS and SQLite locally, switched by DATABASE_URL.

## Assumptions

- The three stations and demo vehicle are seed data for testing; in
  production stations would come from FuelFlux's own database.
- Fill-up amount is entered by the customer in this module; in
  production it should be verified against POS/payment records.

## Deliverables

- Source code with staged Git history
- README with setup and integration notes
- Postman collection and OpenAPI documentation
- Database migration (Alembic) and seed data
- 28 backend tests covering points, returning vehicles, threshold,
  idempotency and double-redemption prevention
- Docker, GitHub Actions CI and AWS EC2 deployment

## Current limitations
- No staff or customer authentication; anyone with a vehicle number can view history or redeem.
- Fill-up amounts are not verified against pump records.
- Idempotency-Key is optional for direct API clients.
- Row locking works on PostgreSQL only and has no automated concurrency tests.
- The demo runs over HTTP, so please use sample data only.