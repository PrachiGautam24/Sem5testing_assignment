# E-Commerce Product and Order REST API

Production-ready REST API built with **Node.js**, **Express.js**, **MongoDB**, **Redis**, **Docker**, **Docker Compose**, **Mocha**, **Chai**, **Supertest**, **GitHub Actions**, and **Docker Hub**.

## Features

- **Product Management API** (`/api/products`): Create, list (with pagination, category & price range filtering), retrieve, update, and delete products.
- **Order Management API** (`/api/orders`): Place, list (with pagination & filtering), retrieve, and update order status (`PENDING`, `CONFIRMED`, `CANCELLED`).
- **Redis Caching (60s TTL)**:
  - Caches `GET /api/products` and `GET /api/products/:id` for 60 seconds via `src/middleware/cache.middleware.js`.
  - Sets `X-Cache: MISS` on cache misses and `X-Cache: HIT` on cache hits.
  - Invalidates cached product data automatically after create, update, delete, or stock-changing order operations.
  - Handles Redis connection failures gracefully by falling back to MongoDB.
- **Server-Side Integrity**:
  - Never accepts `totalAmount` from the client (`400 Bad Request`).
  - Calculates `totalAmount = price × quantity` strictly on the server.
  - Verifies product exists and has sufficient stock before placing an order.
  - Atomically decrements stock and rolls back if order persistence fails.
  - Restores stock when an order transitions to `CANCELLED` (and re-deducts if reactivated).
- **Consistent Validation & Error Handling**: Validates IDs, rejects negative prices/stock and invalid quantities, and returns structured JSON responses with appropriate HTTP status codes.

## Project Structure

```text
.
├── .github/workflows/
│   ├── test.yml                  # Pipeline A: Automated testing (MongoDB + Redis services)
│   └── docker-build.yml          # Pipeline B: Docker Hub build & push (runs only after test.yml succeeds)
├── src/
│   ├── config/                   # Environment, MongoDB, and Redis configuration
│   ├── controllers/              # Product and order request handlers
│   ├── middleware/
│   │   └── cache.middleware.js   # Redis caching middleware (60s TTL, X-Cache HIT/MISS)
│   ├── middlewares/              # Validation, 404, and centralized error handler
│   ├── models/                   # Mongoose schemas (Product, Order)
│   ├── routes/                   # Express route definitions + /api/health
│   ├── utils/                    # ApiError helper
│   ├── validators/               # express-validator rule sets
│   ├── app.js                    # Express app setup
│   └── server.js                 # Server startup & graceful shutdown
├── tests/
│   ├── setup.js                  # Real MongoDB/Redis in CI, in-memory fallbacks locally
│   ├── products.test.js          # Product API & Redis cache/invalidation tests
│   └── orders.test.js            # Order API tests
├── Dockerfile                    # Multi-stage production container image
├── docker-compose.yml            # API + MongoDB + Redis stack
├── .dockerignore
├── .env.example
├── .mocharc.json                 # Mocha config (10s timeout)
└── package.json
```

## API Endpoints

### Health Check
| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Service health check (MongoDB & Redis status) |

### Products (`/api/products`)
| Method | Endpoint | Purpose |
| --- | --- | --- |
| POST | `/api/products` | Create a product (invalidates list cache) |
| GET | `/api/products` | List products (`page`, `limit`, `category`, `minPrice`, `maxPrice`, `sort`) — cached 60s (`X-Cache`) |
| GET | `/api/products/:id` | Get one product — cached 60s (`X-Cache`) |
| PUT | `/api/products/:id` | Update a product (invalidates item & list cache) |
| DELETE | `/api/products/:id` | Delete a product (invalidates item & list cache) |

### Orders (`/api/orders`)
| Method | Endpoint | Purpose |
| --- | --- | --- |
| POST | `/api/orders` | Place an order (rejects `totalAmount` from client) |
| GET | `/api/orders` | List orders (`page`, `limit`, `status`, `customerEmail`) |
| GET | `/api/orders/:id` | Get order details |
| PATCH | `/api/orders/:id/status` | Update order status (`PENDING`, `CONFIRMED`, `CANCELLED`) |

## Local Development

1. Copy environment variables:
   ```bash
   cp .env.example .env
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start MongoDB and Redis (or run the full stack via Docker Compose), then start the server:
   ```bash
   npm run dev
   ```

## Running Tests

Tests run with **Mocha** (10s timeout), **Chai**, and **Supertest** over `tests/**/*.test.js`:

```bash
npm test
```

- **In CI (GitHub Actions)**: Uses real MongoDB (`mongo:7`) and Redis (`redis:7-alpine`) service containers via `MONGODB_URI` and `REDIS_URL`.
- **Locally (when env vars are unset)**: Automatically uses `mongodb-memory-server` and `ioredis-mock`, cleaning up after every test.

## Docker & Docker Compose

Start the full system:

```bash
docker compose up --build -d
```

Check health and Redis caching headers:

```bash
curl http://localhost:3000/api/health
curl -i http://localhost:3000/api/products
```

Stop the system:

```bash
docker compose down
```

## GitHub Actions CI/CD

### Pipeline A: Automated Testing (`.github/workflows/test.yml`)
- Triggers on `push` and `pull_request` targeting `main`.
- Starts `mongo:7` and `redis:7-alpine` service containers.
- Runs `npm ci` and `npm test`. Any failing test fails the workflow.

### Pipeline B: Docker Build and Publish (`.github/workflows/docker-build.yml`)
- Triggers via `workflow_run` only when **Automated Testing** completes with `conclusion == 'success'` on a `push` to `main`.
- Checks out the exact tested commit SHA.
- Authenticates to Docker Hub using GitHub Secrets and pushes tags `<commit-sha>` and `latest`.
- Required repository secrets (`Settings → Secrets and variables → Actions`):
  - `DOCKERHUB_USERNAME`
  - `DOCKERHUB_TOKEN`
