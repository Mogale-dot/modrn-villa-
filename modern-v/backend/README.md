# Modern Villa backend

## Setup

1. Create and activate a Python virtual environment in this folder.
2. Install dependencies with `pip install -r requirements.txt`.
3. Copy `.env.example` to `.env` and add the Supabase project URL and service role key.
4. Start the API with `uvicorn main:app --reload`.

The service role key is server-only. Never put it in website JavaScript or commit `.env`.
Set `SUPABASE_ANON_KEY` to the project's publishable/anon key and `DASHBOARD_ALLOWED_EMAILS` to a comma-separated list of owner account emails. Create those owner accounts in Supabase Auth. Only listed, successfully authenticated accounts can sign in to the dashboard.

Available routes:

- `GET /health` checks that the API is running.
- `POST /api/quote` validates the quote form payload and inserts it into `public.enquiries`.
- `POST /api/contact` validates the contact form payload and inserts it into `public.enquiries`.
- `POST /api/dashboard/login` verifies an owner email and password with Supabase Auth, limited to 3 attempts per client IP in 10 minutes.
- `POST /api/dashboard/refresh` rotates an existing owner session's access and refresh tokens.
- `POST /api/dashboard/password-reset` sends an allowlisted owner a Supabase recovery email.
- `POST /api/dashboard/password-update` validates a recovery session and updates the owner's password.
- `GET /api/enquiries` lists enquiries with search, status/type filters, and pagination.
- `GET /api/enquiries/{id}` reads one enquiry.
- `POST /api/enquiries` creates an enquiry.
- `PATCH /api/enquiries/{id}` updates an enquiry.
- `DELETE /api/enquiries/{id}` deletes an enquiry.
- `GET /docs` opens the interactive API documentation while the server is running.

The website quote form posts to `http://127.0.0.1:8000/api/quote` during local development. Set `WEB_ORIGINS` in `.env` to the origin serving the website if it differs from `http://localhost:5500`.

The dashboard sign-in page is `dashboard-login.html`; successful sign-in opens `dashboard.html`. The API stores the Supabase access and rotating refresh tokens in `HttpOnly` cookies, so page JavaScript cannot read them. The readable `mv_csrf` cookie is only a CSRF token; the dashboard sends it in `X-CSRF-Token` for state-changing requests. Cookie-authenticated requests are also restricted by the `WEB_ORIGINS` list. The dashboard refreshes the access cookie before expiry. Signing out asks Supabase to revoke the session and clears the cookies.

The login rate limit is held in process memory and resets when the backend restarts. The login page displays a countdown based on the `Retry-After` response header. The limiter works for a single backend process; if the service is later scaled across multiple processes or instances, move the counter to a shared store such as Redis so the limit applies across all instances.

API JSON bodies are limited to 32 KiB. Request models reject unknown fields and enforce field-specific lengths and formats before data reaches Supabase.

The backend adds `nosniff`, frame denial, a restrictive referrer policy, a permissions policy, and `no-store` to API responses. It sends HSTS when `APP_ENV=production`. The static site gets a Content Security Policy and the same browser security headers from `vercel.json`; set Vercel's project root directory to `modern-v` so that configuration is applied.

For local HTTP development, use `COOKIE_SECURE=false` and `COOKIE_SAMESITE=lax`. In production, serve both the website and API over HTTPS on the same host (put the API behind a same-origin `/api` reverse proxy), set `APP_ENV=production`, and set `WEB_ORIGINS` to the exact website origin or comma-separated origins. Production always uses secure cookies; `COOKIE_SECURE=true` can also be set explicitly. Secure cookies use the `__Host-` prefix, `Path=/`, and no `Domain` attribute. Keep `COOKIE_SAMESITE=lax`; the dashboard's readable CSRF cookie must share the website host. Update `DASHBOARD_PASSWORD_RESET_URL` to the production HTTPS reset page too.

For password recovery, set `DASHBOARD_PASSWORD_RESET_URL` in `backend/.env` to the absolute URL of `dashboard-reset.html` (for example, `http://localhost:5500/dashboard-reset.html` during local development). Add that exact URL to Supabase Auth's allowed redirect URLs. The recovery page handles the Supabase recovery session and sends the new password to the backend, which enforces `DASHBOARD_ALLOWED_EMAILS`.
