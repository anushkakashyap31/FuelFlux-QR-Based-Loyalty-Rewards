# Integration with FuelFlux Platform

The QR-Based Loyalty & Rewards Module is designed as a **standalone, decoupled service** that can be integrated into the existing FuelFlux ecosystem through RESTful APIs.

It follows an API-first architecture, allowing the FuelFlux platform to communicate with the rewards service without requiring major modifications to its existing application or business logic.

## 1. Integration Architecture

The module can integrate with existing FuelFlux components such as:

- **POS / Fuel Transaction Management:** Sends verified fuel purchase details to the rewards service.
- **Customer Management:** Shares customer and vehicle information for reward identification.
- **Station Management:** Provides station-specific identifiers for QR code generation and transaction tracking.
- **Customer Application:** Displays reward balances, transaction history and available vouchers.
- **Station Operator Dashboard:** Allows authorized operators to validate and consume reward vouchers.

### Architecture Overview

```text
                 EXISTING FUELFLUX PLATFORM
                           |
          +----------------+----------------+
          |                |                |
       POS System     Customer Module   Station Module
          |                |                |
          +----------------+----------------+
                           |
                     REST API / JSON
                           |
                QR LOYALTY & REWARDS
                       SERVICE
                           |
          +----------------+----------------+
          |                |                |
       FastAPI         Business Logic    Database
          |                |                |
          +----------------+----------------+
                           |
                 Customer Rewards Interface
                           |
             Points, History & Redemption
```

## 2. API-Based Integration

The rewards service exposes REST endpoints that can be consumed by the existing FuelFlux backend or frontend.

| Method | Endpoint | Integration Purpose |
|---|---|---|
| POST | `/api/v1/rewards/scan` | Register a fuel transaction and credit reward points |
| GET | `/api/v1/rewards/{vehicle_number}` | Retrieve vehicle reward balance and transaction history |
| POST | `/api/v1/rewards/redeem` | Generate a reward voucher |
| GET | `/api/v1/rewards/qr/{station_id}` | Generate or retrieve a station-specific QR code |
| GET | `/api/v1/rewards/vouchers/{code}` | Verify voucher details |
| POST | `/api/v1/rewards/vouchers/{code}/consume` | Validate and consume a voucher |
| GET | `/api/v1/stations` | List stations |
| GET | `/api/v1/stations/{station_id}/summary` | Station points issued/redeemed and recent transactions |

These APIs currently have no authentication. It must be added before production integration.


## 3. Fuel Transaction Integration Flow

When a customer completes a fuel purchase:

1. The FuelFlux POS system records the fuel transaction.
2. The existing backend sends verified transaction details to the rewards service through its REST API.
3. The rewards service validates the request fields and identifies the vehicle. The POS must verify the transaction before sending it.
4. Reward points are calculated using the configured earn rate.
5. The vehicle's reward balance and transaction history are updated.
6. The updated reward information is returned to the FuelFlux application.

**Example transaction payload:**

```json
{
  "customer_name": "Customer Name",
  "vehicle_number": "MP09AB1234",
  "vehicle_status": "Active",
  "address": "Indore, Madhya Pradesh",
  "fill_up_amount": 500,
  "station_id": "FF-STN-001"
}
```

The request should also carry a unique idempotency key in the `Idempotency-Key` HTTP header to prevent duplicate reward credits if the same transaction is submitted more than once.

## 4. Database Integration Strategy

The rewards module maintains its own data models and persistence layer to keep reward-related operations independent of the existing FuelFlux database.

The integration can map existing FuelFlux customer, vehicle, station and transaction identifiers to the corresponding records in the rewards service.

This approach provides:

- Independent data management.
- Reduced dependency on the existing application schema.
- Easier maintenance and scalability.
- Flexibility to migrate or consolidate databases in the future.

## 5. Deployment and Integration

The service can be deployed independently using Docker and exposed through an API gateway or reverse proxy such as Nginx.

Example deployment endpoint:

```text
https://rewards.fuelflux.in
```

The existing FuelFlux backend can communicate with the deployed service through authenticated HTTPS requests.

Production integration should include service-to-service authentication, role-based access control, transaction verification, secure environment variables, rate limiting and audit logging.

## 6. Integration Benefits

- **Plug-and-Play Architecture:** Can be integrated without restructuring the existing FuelFlux application.
- **Independent Deployment:** The rewards service can be deployed and updated separately.
- **API-First Communication:** Standard REST APIs enable communication between different application components.
- **Configurable Business Rules:** Reward rates, thresholds and discount values can be modified without changing core business logic.
- **Scalability:** The service can support multiple stations and vehicles as the platform grows.
- **Extensibility:** Additional loyalty features, reward categories and promotional campaigns can be introduced in the future.

**Integration Note:** This repository provides the standalone QR Loyalty & Rewards module and its API interfaces. Actual integration with the FuelFlux production platform requires access to its API specifications, authentication mechanism, POS transaction data and database contracts.
