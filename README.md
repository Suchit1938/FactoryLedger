# FactoryLedger

FactoryLedger is a single-owner MERN web application for factory billing, stock, customers, payments, dues, and reports.

## Structure

```text
FactoryLedger/
  client/     React frontend
  server/     Express + MongoDB backend
  .gitignore
  README.md
```

## Client

```powershell
cd client
npm.cmd install
npm.cmd start
```

Optional client environment file:

```text
client/.env
```

Use `client/.env.example` if the API URL changes.

## Server

```powershell
cd server
npm.cmd install
npm.cmd run dev
```

Create `server/.env` from `server/.env.example` before starting the backend.

Use the direct Atlas connection string format if your machine has trouble with `mongodb+srv://` DNS lookups.

## Phase 1 Status

Phase 1 foundation is implemented:

- Owner user model
- MongoDB connection
- bcrypt password hashing
- JWT login
- Auth middleware
- Login page
- Protected routes
- Sidebar app layout
- Empty dashboard shell

After creating `server/.env`, start the backend with:

```powershell
cd server
npm.cmd run dev
```

Start the frontend with:

```powershell
cd client
npm.cmd start
```
