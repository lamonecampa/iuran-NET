# Security notes before public production

The included starter RLS enables anonymous receipt lookup with table SELECT. This is convenient for a demo, but it exposes every payment row to anyone who can call the Supabase API. Do not use this policy unchanged for real resident financial data.

Production hardening:
1. Remove public SELECT policies on `payments` and `payment_months`.
2. Add a Supabase Edge Function `receipt-by-code` that validates a high-entropy receipt code and returns only receipt code, kavling, month(s), amount, created_at and status.
3. Create payments and upload files through an Edge Function or backend. Store the Google Drive shared secret in Supabase secrets, never in VITE env vars.
4. Add CAPTCHA / rate limiting, file MIME inspection, size limits, and duplicate detection for kavling + month.
5. Keep the Drive folder private. If residents need to view a file, issue a short-lived signed URL from a trusted backend.
6. Admin verification should require authenticated admin role and audit log.

The starter app is a scaffold and must be hardened before handling real money evidence.
