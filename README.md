# KANAKKK — online app starter

A responsive browser app for shared household accounts, person-to-person balances, and group bill splitting. Authentication and data are powered by Supabase; it is designed to be hosted as a static website.

## Get it running online

1. Create a project at https://supabase.com/.
2. Open **SQL Editor** in Supabase and run all of `supabase-schema.sql`.
3. In **Authentication → URL Configuration**, set your production website URL and add it to the allowed redirect URLs.
4. In **Authentication → Providers → Email**, enable email sign-up/verification as desired.
5. Host this folder on a static host such as Netlify, Vercel, or Cloudflare Pages. No build step is required.
6. Open the site, choose **Database setup**, and paste the Supabase **Project URL** and **anon/public key**. These are browser-safe values; never use the service-role key.

## Current implementation

- Email/password sign-up, sign-in, and password reset via Supabase Auth.
- Profile registration with a unique username.
- Create multiple household spaces; add income and expenses; total shows green/red/yellow status; transaction history.
- Send a person connection request by username; once accepted, connected users can record mutual debt transactions.
- Create groups and record bills with equal-split support.
- Database row-level security policies restrict household, group, and personal transaction access.

## Important notes before real-world use

This is a functional starter, not a fully audited financial product. The current UI still needs the invitation inbox/acceptance controls, admin member-management screens, complete separate-share amount entry, and realtime subscription polish. The connection request must be accepted by the recipient before either party can see/add shared transactions. The starter currently creates a request but does not yet include that acceptance UI. Test with two separate accounts before relying on it. Have the SQL/RLS policies reviewed before storing sensitive financial records.
