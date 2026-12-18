# Rentora

Rentora is a rental management project for landlords, tenants and administrators. The React client and Express API share MongoDB records across three role-specific dashboards. The separate homepage demo uses fictional records and resets when closed. See the [production deployment guide](docs/deployment.md) for hosting.

## Landlord dashboard

[Sign in as a landlord](http://localhost:5173/dashboard/landlord) to manage your portfolio. [View an example dashboard with fictional records](docs/landlord-dashboard.jpg).

1. Add one property per rentable unit. Units in a building can share an address. Archive unused units to preserve their history and restore them as needed.
2. Add a tenant from Properties or Tenants. The first and last lease months are inclusive. A blank last month keeps the lease active. Use Edit lease to set its end. Tenant contact details are private landlord records. Entering an email does not create a login or grant access.
3. Choose a month in Rent tracker. Rent is a fixed amount in USD per full calendar month. Due days beyond the end of a month fall on its final day. For a rent change after payments, end the original lease and enter a new one starting the following month.
4. Record full or partial payments already received outside the app. Payments shows all months. Print receipts or void an incorrect entry with a reason and record its replacement. The chart groups payments by rent month, regardless of the date received.
5. Open Maintenance to log a request, set its priority and update its status or work notes. Open counts include work in progress.

The dashboard loads each landlord’s complete history. Each property stores its leases, payments and requests together. Concurrent edits use a version check. Reload if another tab saved changes first.

## Tenant invitations and records

Open **Tenants** as a landlord. Select **Invite tenant** on the correct lease and confirm the email address. Development without SMTP displays a private link to copy. With SMTP configured, the server emails the link. The invitation expires after 72 hours, can be used once, and is replaced by a newer invitation. **Revoke access** disconnects a tenant or invalidates a pending link while preserving the lease history.

Open the invitation in a separate browser profile to test both roles. Register or log in as the tenant with the invited email and select **Accept invitation**. [The tenant dashboard](http://localhost:5173/dashboard/tenant) shows balances through the current month, the next unpaid due date and rental details. Choose a lease when several are connected. Rent history includes monthly and payment status filters and PDF receipts for payments that have not been voided. The dashboard uses a shared illustration for rental properties.

Tenants can submit requests during an active lease. In the landlord Maintenance view, use **Update request** and **Response to tenant** to share an update. Work notes remain private. Switching back to a dashboard tab or reloading it refreshes the records. [Example tenant dashboard](docs/tenant-dashboard.jpg)

## Platform administration

[The private admin dashboard](http://localhost:5173/dashboard/admin) provides account search, role and status filters, property and maintenance summaries, and access controls. Suspending a landlord or tenant revokes sessions immediately. Restoring access requires a fresh login. The last 20 access changes for each account include the time, operator and reason. Admin accounts cannot be created or suspended through these controls. See [Provision an administrator](#provision-an-administrator) and the [admin screenshot](docs/admin-dashboard.jpg).

## Local development

Use Node.js 24 and npm from the project root. On Windows, use `npm.cmd` if PowerShell blocks `npm.ps1`.

| Command | Purpose |
| --- | --- |
| `npm ci` | Install dependencies from the lockfile on a fresh checkout |
| `npm run dev` | Start MongoDB, Express and Vite together at http://localhost:5173 |
| `npm run build` | Build the client into `client/dist/` |
| `npm start` | Run Express and serve the compiled client when `NODE_ENV=production` |
| `npm run preview` | Serve the last client build only. Use the dev command for the complete app. |
| `npm test` | Run API tests, build the client and run Playwright on port 5174 with isolated MongoDB databases |

The browser tests use an installed copy of Google Chrome. [Brand assets and image prompt](docs/branding.md) are documented separately.

## Accounts and local data

Visit http://localhost:5173/register to create a landlord or tenant account. Use http://localhost:5173/login to log in again. Passwords require at least 12 characters with a 72-byte limit. A session lasts one day. Up to ten sessions are kept per user. Logging out revokes the current session and password resets revoke all sessions.

Without a MongoDB URI the development launcher runs a local MongoDB process bound to loopback. The first run on a new checkout downloads the MongoDB executable. Account data persists in `server/.local/data/`. Keep the entire ignored `server/.local/` folder private. The local database is for use on a trusted development machine.

For a separate database, copy `server/.env.example` to `server/.env` and set `MONGODB_URI`. Set `APP_ORIGIN` to the exact browser origin without a trailing slash. The client uses same-origin `/api` routes.

### Reset a password

Choose **Forgot password?** on the login page. With no SMTP configuration, open the latest link in `server/.local/reset-link.txt` locally. This file contains a sensitive, single-use link valid for 15 minutes. It is overwritten by the next successful request. To deliver email, configure both `SMTP_URL` and `MAIL_FROM` and restart the API.

### Provision an administrator

When using the project-local database, first stop the dev server so the command can open the same data directory. Run `npm run admin:create -- admin@example.com "Full Name"` with the intended administrator’s email and name. The command creates a new account and prints a private 15-minute link to set its password. It refuses to promote an existing account. Restart the app and open the link. Public registration only accepts landlords and tenants.

## Where files belong

| Path | Purpose |
| --- | --- |
| `client/public/` | Static files such as the favicon |
| `client/src/app/` | App entry point, routing and providers |
| `client/src/assets/branding/` | Logos and brand artwork |
| `client/src/components/` | Shared UI and layouts |
| `client/src/features/` | Landing page, authentication and role-specific dashboards |
| `client/src/api/` | Shared API client |
| `client/src/styles/` | Global styles, colors and typography |
| `server/src/config/` | Server configuration and environment validation |
| `server/src/db/` | MongoDB connection and database setup |
| `server/src/middleware/` | Authentication, role checks and error handling |
| `server/src/modules/` | Routes, validation, business logic and data models grouped by feature |
| `client/tests/`, `server/tests/`, `tests/e2e/` | UI tests, API tests and complete user flows |
| `docs/` | Project decisions and deployment instructions |

## Build order

1. Create the branded landing page and responsive layout.
2. Add registration, login and server-side role checks. Connect MongoDB for user accounts.
3. Build the landlord dashboard for property, lease and rent management.
4. Build the tenant dashboard for rent history, receipts and complaints.
5. Build the admin dashboard for platform management.
6. Verify persistence and access controls across all features. Use real database operations as each feature is built.
7. Run end-to-end tests and prepare for deployment.

For each feature, validate input on the client and server, connect controls to real actions, and test success and failure cases. Keep database credentials in `server/.env` and use `server/.env.example` as the local configuration template.
