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
- `POST /api/dashboard/login` verifies an owner email and password with Supabase Auth.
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

The dashboard sign-in page is `dashboard-login.html`; successful sign-in opens `dashboard.html`. The browser stores the access token, rotating refresh token, and expiry in tab-scoped session storage. The dashboard refreshes the tokens shortly before expiry and signs out if Supabase rejects the refresh token.

For password recovery, set `DASHBOARD_PASSWORD_RESET_URL` in `backend/.env` to the absolute URL of `dashboard-reset.html` (for example, `http://localhost:5500/dashboard-reset.html` during local development). Add that exact URL to Supabase Auth's allowed redirect URLs. The recovery page handles the Supabase recovery session and sends the new password to the backend, which enforces `DASHBOARD_ALLOWED_EMAILS`.
