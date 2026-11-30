# Mini Bulk Outreach Platform

A React + Tailwind frontend and Express + MongoDB backend for creating email campaigns, importing prospects, scheduling follow-ups, and stopping sequences when replies arrive.

## Requirements
- Node.js 20+
- MongoDB running locally or a MongoDB Atlas connection string
- Nylas v3 account and connected test mailbox for live email testing

## Setup
1. Copy `server/.env.example` to `server/.env` and fill in values.
2. Install dependencies:
   ```bash
   npm install
   npm install --prefix server
   npm install --prefix client
   ```
3. Start frontend and backend from the root:
   ```bash
   npm run dev
   ```
4. In a third terminal, start the background worker with `npm run worker`.
5. Frontend: http://localhost:5173 | API: http://localhost:5000

## Nylas setup
Create a Nylas application, configure the OAuth callback as `http://localhost:5000/api/mailboxes/nylas/callback`, and set `NYLAS_CLIENT_ID`, `NYLAS_API_KEY`, and `NYLAS_CALLBACK_URI`. Connect only a mailbox you own and use recipient addresses you control. Live send is disabled unless `DRY_RUN=false`.

## Notes
- Signup/login use bcrypt password hashing and JWT-protected APIs.
- CSV imports accept `firstName,lastName,email,company,title` and reject malformed rows; duplicate email addresses are skipped.
- The worker polls due jobs, atomically claims them, checks reply status before sending, and schedules the next step only after success.
- `DRY_RUN=true` logs simulated sends without calling Nylas.
- Classification uses simple keyword rules and always stops the sequence when a matched reply is received.
- Nylas v3 webhook signature verification should be configured against the signing secret for your Nylas application. The sample endpoint includes a shared-secret guard; verify the exact signature header and payload for your configured Nylas webhook version before production use.
- External email providers cannot guarantee exactly-once delivery. If the provider accepts a message and the worker crashes before saving its provider ID, a retry may send a duplicate. Reconcile provider sent messages before retrying ambiguous jobs.
- Daily quota is counted per mailbox using UTC calendar days. Quota-exhausted jobs are deferred until the next UTC day.

## Demo
Create an account, sign in, create a campaign with two steps, import a CSV containing at least five addresses you control, then activate it. For local development, leave `DRY_RUN=true`. For a live demo, configure Nylas and a public HTTPS webhook URL (for example, a secure tunnel) and use only your own test mailboxes/aliases.
