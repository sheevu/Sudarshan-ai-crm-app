# Vyapai AI Business OS

**Bolkar Chalao Apna Business.** Built for Sudarshan AI Labs.

## Run the sample workspace

Use Node.js 22 or 24. Run `npm ci`, then `npm run dev` and open `http://localhost:3000`. With both Supabase public variables unset, Vyapai opens a labeled sample workspace. Example records and edits stay in the current browser. Avoid entering customer or financial information into the sample.

## Configure a live workspace on Vercel

1. Create a dedicated Supabase project. Apply the SQL files in `supabase/migrations` in filename order using the Supabase CLI or SQL Editor.
2. Set the Supabase project URL and publishable key from `.env.example`. Set up email delivery and include the Vercel HTTPS origin in the Auth redirect allowlist. Set production and preview values separately. Use separate databases for those environments. The Supabase URL and publishable key are build-time client variables.
3. Build with `npm run build`, or import the repository into Vercel as Next.js. Use Node 22 or 24. Sign in using the email magic link, then create an empty workspace. Owners can add verified users as Manager or Staff under Settings. Managers can work with financial records. Staff access covers CRM, follow-ups and inventory reads. Review audit events in Settings.
4. Configure the integrations needed for the pilot. Store all provider secrets in server-only environment variables. Rebuild after updating a public environment variable.

## Deploy on Netlify

Connect this repository and its `main` branch in Netlify. The committed `netlify.toml` sets the Next.js build output and Node.js 24. Configure the same environment variables and Supabase Auth redirect origin described above for the Netlify domain. Keep private integration credentials in the hosting provider’s environment settings.

## Integrations

| Feature | Setup and scope |
| --- | --- |
| AI Munim and Diary Scanner | Set `GEMINI_API_KEY` and `GEMINI_MODEL`. A server-side schema validates suggested actions. Reads use actual workspace records. Invoices and diary entries open a human review form before posting. Receipt images are sent to Gemini for extraction and archived in private tenant-scoped storage. Browser microphone input and text-to-speech depend on browser support and permissions. |
| Google Sheets | In a dedicated workbook, create a `Contacts` tab with columns Name, Type, Phone, Email, GSTIN, Segment and a `Vyapai Report` tab. Share it with the configured Google service account, enable the Sheets API and enter all four `SHEETS_*` settings. The owner can preview up to 25 contacts and confirm import, or explicitly overwrite the report range `A1:B7`. The workbook applies to the configured workspace only. |
| Phone access | Set all `TWILIO_*` settings, the Supabase service-role key and a random `PHONE_CODE_SECRET` of 32 or more characters. Set the Twilio number’s incoming Voice webhook to an HTTPS POST to the exact `TWILIO_VOICE_URL`, ending in `/api/phone/voice` with no query string. After creating a four-minute, single-use code in AI Munim, call and enter it. Callers can request today's sales or tomorrow’s count of due invoices in Hindi using voice or keypad. Phone calls cannot post records. |
| WhatsApp and Gmail | Owners approve overdue reminders before opening the drafted message in the selected provider. Live workspaces log reminder approvals. The operator confirms sending in that provider. Background delivery and delivery receipts require separate provider integrations. |
| UPI and PDFs | Add the business UPI ID to generate a QR for the actual outstanding balance. Bank references and payments are recorded manually. Browser print supports saving the formatted invoice or report as PDF. |
| Digital Dukaan | Add a WhatsApp number in international numeric format, mark products as visible and enable public publishing in workspace settings. The public route exposes published product fields only. |

## Accounting and data boundaries

- Currency is stored in integer paise. The dashboard uses Indian business dates. Revenue excludes GST. Quotations are excluded from sales and stock deductions. Posted invoices, payments, purchases and expenses are immutable through the application.
- Issued invoices get a tenant-specific financial-year serial. Invoices support a single line, GST fields and optional inventory linkage. Confirm applicability of invoice fields, e-invoicing, returns, credit notes and statutory reporting with your accountant for the businesses using the platform. Verify opening balances and inventory before switching from an existing system.
- Business Doctor uses transparent historical rules and averages. Profit is an operating estimate based on recorded cost of goods and expenses. Receipt cash surplus is a separate estimate. Forecasts display an insufficient-history state when the required records are missing.
- The CRM dashboard, navigation and quick-add forms support Hindi. WhatsApp drafts support Hindi, Hinglish and English. Some advanced screens still use English labels.
- The PWA uses a generic offline page and recovers unsaved form drafts per device, user and workspace. It keeps private API responses out of the service worker cache. Use a trusted device for draft recovery.
- Before a general rollout, exercise live Auth, Storage, phone and AI using staging credentials, confirm permissions and backup/restore, and validate tax documentation and invoice correction workflows with representative businesses.

## Verification

- `npm test` runs financial calculations and the database migrations against PostgreSQL-compatible PGlite. The migration test sets up minimal equivalents of the platform Auth and Storage schemas.
- `npm run build` checks typing and creates the production build.
- Run the sample app and then `npx playwright install chromium` and `npm run test:e2e`. The optional `VYAPAI_TEST_URL` points tests at a different sample deployment.
