# AARAMBH INNOVEX 2026 setup

The event experience is available at `/aarambh-innovex2026`. Its admin page is a direct URL at `/aarambh-innovex2026/admin`; it is intentionally absent from the existing website navigation and footer. The application API uses the existing AARAMBH Supabase project and the site's existing Resend provider.

## Database migration review

The read-only audit output supplied on 15 December 2026 shows the existing `public.admin_users(user_id, role)` table and its current RLS policy, plus `public.is_content_admin()`. No Innovex tables or similarly named submission functions appear in the supplied inventory. Existing website tables and policies are not altered by the proposal.

Proposed additive migration: `supabase/migrations/202612150001_innovex_event.sql`.

**The migration has not been applied.** Review the SQL file first. Only after review, apply it in the SQL Editor of the existing AARAMBH Supabase project. It creates seven `innovex_*` tables, seeds 30 startup and 10 food stalls without overwriting, enables RLS, and adds server-only atomic submission, email-delivery and admin-management functions. `innovex_email_deliveries` stores organizer and applicant delivery states independently; it is private to the service role. The migration deliberately stops with an exception if any of its target table/function names already exist. Do not run it against a different Supabase project.

After applying, confirm the seven new tables appear in the Table Editor, that all seven have RLS enabled, and that the existing `admin_users`, content tables, policies and records remain unchanged. Database insert/RLS/locking tests require a post-migration connection and are not claimed as complete here.

## Vercel configuration

In the existing AARAMBH website project, retain its current `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Add these server-side variables for Production (and Preview only if desired):

| Variable | Value |
| --- | --- |
| `SUPABASE_URL` | The URL of the same existing AARAMBH Supabase project |
| `SUPABASE_SERVICE_ROLE_KEY` | That project's service-role key; server environment only, never `VITE_` |
| `RESEND_API_KEY` | Existing Resend sending key |
| `INNOVEX_FROM` | An address on a verified AARAMBH sender domain |

If `INNOVEX_FROM` is omitted, the endpoint falls back to the existing `PRODUCT_TESTING_FROM`. The chosen sender must be verified with Resend. Redeploy after setting environment variables. For local testing, add the values to ignored `.env.local`. Do not paste a service-role key into chat or source control.

The public forms write through server-side RPCs, generate reference IDs, and send the submission to `aarambh.community.team@gmail.com` plus an applicant acknowledgement. The application/registration and two outbox rows are created in the same database transaction. Each recipient has an independent status, attempt counter, persisted Resend idempotency key and frozen request payload in the service-role-only outbox. A delivered message's payload is cleared after acceptance. Successfully accepted messages are skipped on retry; known provider rejections can be retried under a new attempt key. An ambiguous provider result reuses its original key and exact email payload during Resend's documented 24-hour idempotency window. If that result remains ambiguous beyond 23 hours, automatic sending stops, the retained payload is cleared and the delivery is marked `unknown` for manual reconciliation rather than risking a duplicate. A stall selection creates a 30-minute pending hold only; it is never confirmed automatically. Admin approval, manual payment verification and explicit stall confirmation are separate steps.

## Admin access

Visit `/aarambh-innovex2026/admin` directly and sign in with the existing AARAMBH Supabase Auth account. The API checks that account against the existing `admin_users` table and permits `super_admin` and `admin` roles. Editors and non-admin users cannot read Innovex applications. The dashboard supports application review, approval/rejection, quote generation/email, payment records, follow-up notes and WhatsApp links, explicit stall confirmation, sponsor enquiry management, and visitor passes with QR PNG email attachments.

## Checks and live verification limits

The automated API tests use injected Supabase and Resend responses; they do not touch production records or send real emails. Production database operations, real email delivery, admin session permissions and the live direct route must be verified after the proposed migration is reviewed/applied and Vercel variables are configured. The actual VBIT ground image was not present in the repository; the page uses the labeled conceptual layout requested as the interim option.
