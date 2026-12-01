# Supabase Setup

1. Create a Supabase project.
2. In the Supabase SQL Editor, run `supabase-schema.sql` to create the workouts table and its row-level security policies.
3. In Authentication URL Configuration, set the site URL to your deployed GitHub Pages URL and add these redirect URLs:
   - `http://localhost:5173/`
   - `http://localhost:5174/`
   - Your deployed GitHub Pages URL, including its repository path if applicable.
4. Copy `.env.example` to `.env.local` and fill in the project URL and publishable key. Local Vite runs will then use Supabase instead of browser-only storage.
5. In GitHub, add repository Actions variables named `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. The Pages workflow passes them into the production build.

Runners sign up or sign in with an emailed link. New runner accounts must confirm their email and be approved by a coach before they can access their records. Row-level security restricts approved runners to their own workouts; coaches can view all records. Never use a Supabase service-role key in the browser or GitHub Pages build.

If an existing project reports `permission denied for table workouts`, rerun `supabase-schema.sql` in the SQL Editor. Its table grants allow the authenticated role to access the table, while the row-level security policies still restrict which workouts each runner can access.

Existing projects must rerun `supabase-schema.sql` to enable editing workouts and to create the race results and season settings tables with their access policies. Signed-in runners' season dates are stored in Supabase and follow their accounts across devices. In local-only mode, season dates last only until the page is reloaded. Browser-stored workouts and old season dates are not imported into Supabase.

Rerun `supabase-schema.sql` after updating to add the supplemental-training and daily-feeling columns to an existing workouts table. Existing workouts are retained. Runners' notes and training details are visible to project administrators alongside their workouts.

## Coach setup

1. Rerun `supabase-schema.sql` in the SQL Editor. This creates the coach registry and approval policies without deleting existing workouts, races, or season settings. **Existing runner accounts will need coach approval before they can access their saved data.**
2. Ensure the first coach already has a Supabase Auth account. In the SQL Editor, replace the example address with the coach's real address and run:

   ```sql
   insert into public.coach_accounts (user_id)
   select id from auth.users where lower(email) = lower('coach@example.com')
   on conflict do nothing;
   ```

   Confirm that one row was inserted. Only a trusted project administrator should assign coach roles; coaches cannot promote users through the app.
3. Install or run the Supabase CLI, authenticate, and deploy the function to your project:

   ```sh
   npx supabase login
   npx supabase functions deploy coach-users --remote=YOUR_PROJECT_REF --yes
   ```

   Keep JWT verification enabled. Supabase supplies `SUPABASE_URL` and server-side secret keys to Edge Functions. Never put a secret or service-role key in the frontend or GitHub Pages build.
4. In Supabase Auth settings, enable **Allow new users to sign up** and **Confirm Email**, and disable anonymous sign-ins. Runners sign up using the email field in the app, confirm their email, and then wait for a coach to approve them. Pending and unconfirmed accounts cannot access training data; coaches can approve confirmed accounts from the Coach page.
5. Configure a custom SMTP provider for signup confirmation and magic links. Supabase's default email service is restricted to project team addresses and has low rate limits, so it is not sufficient for outside runners.
6. Sign in as the coach and test signup, email confirmation, approval, account deletion, and data visibility with separate test accounts. The Coach page shows all users' workouts, race results, season dates, and feeling notes. Deleting a runner permanently deletes the account and associated records; coach accounts cannot be deleted from this page.

Keep the Edge Function deployed separately from the Pages site. GitHub Pages deployment does not deploy functions or apply SQL changes automatically.