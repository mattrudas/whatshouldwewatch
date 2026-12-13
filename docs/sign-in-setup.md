# Turning on Google sign-in

The code is already on the site. Sign-in stays switched off ("Sign-in isn't live yet") until these steps are done. Allow about 20 minutes.

## 1. Create the Supabase project

1. Sign up at https://supabase.com and create a new project (free plan). Name it `whatshouldwewatch`, pick a US region, and save the database password somewhere safe.
2. Open **SQL Editor → New query**, paste everything from `supabase/schema.sql`, and click **Run**. This creates the `profiles` table that stores each user's services.
3. Go to **Project Settings → API** and copy two values: the **Project URL** and the **anon public** key.

## 2. Create the Google sign-in client

1. Go to https://console.cloud.google.com, create a project called `Whatshouldwewatch`.
2. **APIs & Services → OAuth consent screen**: choose **External**. Fill in:
   - App name: Whatshouldwewatch.tv
   - Support email: your email
   - App home page: https://www.whatshouldwewatch.tv
   - Privacy policy: https://www.whatshouldwewatch.tv/privacy
   - Authorized domain: whatshouldwewatch.tv
   - Scopes: just the defaults (email, profile, openid)
   Then publish the app (Publishing status → **In production**). These scopes don't need Google's review.
3. **APIs & Services → Credentials → Create credentials → OAuth client ID**:
   - Type: **Web application**
   - Authorized JavaScript origins: `https://www.whatshouldwewatch.tv`
   - Authorized redirect URI: `https://<your-project-ref>.supabase.co/auth/v1/callback` (Supabase shows this exact URL in step 3 below)
4. Copy the **Client ID** and **Client secret**.

## 3. Connect Google to Supabase

1. In Supabase: **Authentication → Sign In / Providers → Google**. Turn it on and paste the Client ID and Client secret. Save.
2. **Authentication → URL Configuration**:
   - Site URL: `https://www.whatshouldwewatch.tv`
   - Redirect URLs: add `https://www.whatshouldwewatch.tv/**` (and `http://localhost:3000/**` if you test locally)

## 4. Add the keys to Vercel

In Vercel: **whatshouldwewatch → Settings → Environment Variables**, add for Production (and Preview):

| Name | Value |
| --- | --- |
| `SUPABASE_URL` | the Project URL from step 1 |
| `SUPABASE_ANON_KEY` | the anon public key from step 1 |

Then redeploy (Deployments → the latest one → Redeploy). The Sign in button now opens Google.

The anon key is safe to be public; the database rules in `schema.sql` mean each person can only read and change their own row. Never put the **service_role** key in Vercel or the site.

## How it behaves

- Signing in is optional. Nothing on the site needs an account.
- After signing in, the services picked on the home page are saved to the account and the home page opens with them on later visits.
- The nav shows "Signed in as <first name>"; clicking it opens a small menu with Edit services and Sign out.
- Google is the only sign-in option for now (Apple and email were removed until they work).

## Watchlist and ratings (Dec 2026)

Run `supabase/schema.sql` again in **SQL Editor** (it's safe to re-run). It adds two tables:
- `library`: where each title stands for each user now (on their watchlist, loved it, or not for me).
- `library_events`: every change, kept forever, for building recommendations later.
