# Rentora deployment

Run the React build and API on one Node.js 24 web service with HTTPS and an external MongoDB database. Use a single application instance initially. Request limits use process memory and the admin view loads the directory into memory before filtering.

## Install and launch

The release ZIP includes the optimized client in `client/dist`, the Express source and the npm workspace manifests. Extract the ZIP into an empty release directory. From its root run `npm ci --omit=dev`. When deploying directly from the source tree instead, run `npm ci --include=dev` and `npm run build`.

Set these values in the host’s secret and environment settings. Keep production credentials outside the repository and ZIP.

| Variable | Value |
| --- | --- |
| NODE_ENV | production |
| APP_ORIGIN | Public HTTPS origin, for example `https://rentals.example.org`, with no path or trailing slash |
| PORT | Web service port assigned by the host, defaults to 5000 |
| TRUST_PROXY_HOPS | 0 for direct connections, or the exact number of trusted reverse proxies between the client and this service. Restrict direct access when trusting a proxy. |
| MONGODB_URI | Authenticated MongoDB URI with the Rentora database name, TLS and a user scoped to that database |
| JWT_SECRET | Stable private random value, at least 32 bytes. Generate once using `node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"` |
| SMTP_URL | SMTP connection URL with credentials from the email provider. Use encrypted transport and URL-encode special characters. |
| MAIL_FROM | Verified sender address for recovery and invitation emails |
| TZ | Set the server timezone to the region used to record payment dates, for example `Asia/Karachi` |

Allow database connections from the web service and enable backups. Start with `npm start` from the release root. Forward HTTPS traffic for the whole origin to the web service. The production server binds to all interfaces and handles client navigation and API routes. Do not expose the development server or the project-local database.

## Release verification

1. Configure the platform health check at `GET /api/health`. Expect HTTP 200 and `{"ready":true}`. A disconnected database returns 503.
2. Open the HTTPS homepage and reload `/login` directly. Verify the origin and secure cookie setup by logging in.
3. Run `npm run admin:create -- admin@example.com "Full Name"` in a private host shell, substituting the actual administrator’s details. Use the printed one-time setup link within 15 minutes. Do not store it in shared logs.
4. Using controlled test addresses, check invitation and password reset delivery, tenant acceptance, recording a payment, downloading a PDF and replying to a maintenance request.
5. Check that another tenant cannot view the lease, then suspend and restore the test account as an administrator.
6. Keep the previous working release and a database backup. If the health or sign-in checks fail, return traffic to the previous release and investigate before retrying. Preserve existing database records.

The production service does not collect or transfer funds. It provides a USD ledger for payments received externally. Receipt PDFs use the built-in Helvetica font, which has limited support outside Western European text.
