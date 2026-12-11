# FactoryLedger

FactoryLedger is a MERN web application (with PWA support) for factory billing, inventory, customers, suppliers, payments, dues, daily cashbook, expenses, and reports.

## Key Features

- **Sales & Billing:** Create customer bills with carton/packet/piece rate handling, cancel unpaid bills with reasons, view bill history, export printable slips (PDF/PNG), and share or auto-send bills via WhatsApp Cloud API.
- **Customers & Receivables:** Manage customer profiles, opening balances, party statements, payment receipts, settlement discounts/round-offs, payment reversals, and customer due follow-ups.
- **Purchases & Payables (Owner):** Record supplier purchases, manage supplier ledgers, track payable dues, and log outgoing supplier payments.
- **Inventory & Stock:** Track warehouse stock valuation, stock-in, bulk stock-in, adjustments, transfers, and physical stock counts.
- **Daily Register, Expenses & Reports:** Track daily cashbook balances, log expenses and monthly rent, and view date-range reports and charts.
- **Role-Based Access & Admin:** Supports `owner` and `staff` accounts with JWT authentication, settings management, staff management, audit logs, and backup export.
- **Installable PWA:** Includes a web app manifest, square app icons, a production service worker (`sw.js`), and an in-app install button on supported browsers.

## Tech Stack

- **Frontend:** React 19, React Router 7, Vite 6, Axios, Recharts, Lucide icons, `jspdf`, `html-to-image`
- **Backend:** Node.js, Express 4, Mongoose 8 (MongoDB), JWT (`jsonwebtoken`), `bcryptjs`
- **Testing:** Vitest + Testing Library + jsdom (client), `node --test` + Supertest + `mongodb-memory-server` (server)

## Structure

```text
FactoryLedger/
  client/              React + Vite frontend and PWA assets
    public/            App icons, manifest.webmanifest, sw.js
    src/               Components, pages, hooks, services, styles, tests
  server/              Express + MongoDB REST API
    src/               Config, controllers, middleware, models, routes, services, utils
    tests/             Unit and API integration tests
  .gitignore
  README.md
```

## Prerequisites

- Node.js (LTS recommended) and npm
- A MongoDB database (local MongoDB or MongoDB Atlas)

## Environment Variables

### Server (`server/.env`)

Create `server/.env` from `server/.env.example`:

| Variable | Description |
| :--- | :--- |
| `PORT` | API server port (default `5000`) |
| `MONGO_URI` | MongoDB connection string (use direct Atlas format if `mongodb+srv://` DNS fails) |
| `JWT_SECRET` | Secret key used to sign JWT tokens |
| `JWT_EXPIRES_IN` | Token lifetime (e.g. `1d`) |
| `OWNER_NAME` | Seeded owner account display name |
| `OWNER_EMAIL` | Seeded owner login email |
| `OWNER_PASSWORD` | Seeded owner login password |
| `CLIENT_ORIGIN` | Allowed frontend origin(s) for CORS (comma-separated, e.g. `http://localhost:5173`) |
| `WHATSAPP_TOKEN` | Optional Meta WhatsApp Cloud API access token |
| `WHATSAPP_PHONE_NUMBER_ID` | Optional WhatsApp sender phone number ID |
| `WHATSAPP_API_VERSION` | Graph API version (default `v21.0`) |
| `WHATSAPP_TEST_RECIPIENT` | Optional test phone number override |
| `WHATSAPP_AUTO_SEND` | Auto-send WhatsApp bill on creation (`true` / `false`) |
| `WHATSAPP_TEMPLATE_NAME` | Optional approved WhatsApp template name |
| `WHATSAPP_TEMPLATE_LANGUAGE` | Template language code (default `en_US`) |

### Client (`client/.env`)

Optional — create `client/.env` from `client/.env.example` if your API is not at `http://localhost:5000/api`:

| Variable | Description |
| :--- | :--- |
| `VITE_API_URL` | Base URL for the backend API (default `http://localhost:5000/api`) |

## Running Locally

### 1. Start the Backend

```powershell
cd server
npm.cmd install
npm.cmd run dev
```

For production mode without `nodemon`:

```powershell
npm.cmd start
```

### 2. Start the Frontend

```powershell
cd client
npm.cmd install
npm.cmd start
```

The Vite dev server runs on `http://localhost:5173` (bound to `0.0.0.0` for local network testing).

## Testing & Production Build

### Client

```powershell
cd client
npm.cmd test
npm.cmd run build
npm.cmd run preview
```

### Server

```powershell
cd server
npm.cmd test
```

## PWA Support

- The service worker ([client/public/sw.js](client/public/sw.js)) registers automatically in production builds (`npm.cmd run build` / `npm.cmd run preview`).
- Browsers require **`https://`** (or `localhost` during local testing) to offer PWA installation.
- `/api/*` requests bypass the service worker cache so billing, stock, and ledger data stay live.

## Deployment Notes

- **Backend (`server/`):** Deploy as a Node web service (`npm start`), set `NODE_ENV=production` and all required `server/.env` variables, set `CLIENT_ORIGIN` to your live frontend URL, and point health checks to `GET /api/health`.
- **Frontend (`client/`):** Deploy as a static site (`npm run build`, output directory `dist`), set `VITE_API_URL` to your live backend `/api` URL, and configure SPA fallback rewrites to `/index.html` so client-side routes refresh cleanly.
- **Database:** Host on MongoDB Atlas and allow inbound network access from your backend host.
