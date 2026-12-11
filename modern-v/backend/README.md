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
- `GET /api/enquiries` lists enquiries with search, status/type filters, and pagination.
- `GET /api/enquiries/{id}` reads one enquiry.
- `POST /api/enquiries` creates an enquiry.
- `PATCH /api/enquiries/{id}` updates an enquiry.
- `DELETE /api/enquiries/{id}` deletes an enquiry.
- `GET /docs` opens the interactive API documentation while the server is running.

The website quote form posts to `http://127.0.0.1:8000/api/quote` during local development. Set `WEB_ORIGINS` in `.env` to the origin serving the website if it differs from `http://localhost:5500`.
