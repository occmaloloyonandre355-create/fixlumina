# Deploying FixLumina on Vercel

Everything runs on Vercel: the React app is served as static files and the API in `api/` runs as serverless
functions. The database is PostgreSQL (Neon, added from the Vercel dashboard). Photos are stored in the database.

## 1. Put the project on GitHub
Push this folder to a GitHub repository (the `.gitignore` already keeps secrets and `node_modules` out).

## 2. Import it into Vercel
1. Vercel dashboard → **Add New… → Project** → pick the repository.
2. **Framework Preset: Other.** Leave Root Directory empty. Build settings come from `vercel.json`
   (they build `frontend/` and publish `frontend/dist`).
3. Press **Deploy**. The first deploy will load the page, but login will not work until steps 3 to 5 are done.

## 3. Add the database
Project → **Storage** tab → **Create Database** → choose **Neon (Postgres)** → connect it to this project
(all environments). Vercel adds the `DATABASE_URL` variable for you. The code also accepts `POSTGRES_URL`.

## 4. Add the login secret
Project → **Settings → Environment Variables** → add `JWT_SECRET` for Production, Preview and Development.
Use a long random value. To generate one, run:

```
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## 5. Create the tables and sample data
Pick one:

- **Easiest:** open your Neon database (Storage tab → *Open in Neon*), open the **SQL Editor**, paste the whole of
  `database.sql`, and run it.
- **From your computer:**
  ```
  npm install
  npx vercel link
  npx vercel env pull .env.local
  npm run db:setup
  ```

`database.sql` can be run again at any time, but it **wipes all data** each time. Do not run it on the live site
after real people have registered.

## 6. Redeploy and test
Deployments → latest → **Redeploy** (environment variables only apply to new deployments).

1. Open `https://YOUR-SITE.vercel.app/api/health`. It should show `"api":"ok"` and `"db":"ok"`.
2. Open the site and use a demo button on the login page:
   resident `demo.resident@fixlumina.test`, staff `demo.staff@fixlumina.test`, admin `demo.admin@fixlumina.test`.
3. Try: register, log in, add a concern with a photo, edit it, log out.
   Log in as admin → assign it to staff. Log in as staff → set In progress, then Resolved with a review.
   Back as the resident, check the notification.

## Working on your computer
Create `.env.local` from `.env.example` (any Postgres database works, for example a free Neon one), then:

```
npm install
npm --prefix frontend install
npm run db:setup        # once, creates the tables
npm run dev:api         # terminal 1: API on http://localhost:3000
npm run dev:frontend    # terminal 2: app on http://localhost:5173
```

`npm run test:api` runs an automatic check of the whole API (login, logout, upload, add, edit, update, resolve,
roles, admin features). It **resets** the database in `DATABASE_URL`, so point it at a throwaway database.

## What changed from the PHP version
| Before (PHP) | Now (Vercel) |
| --- | --- |
| `api/*.php` | `api/*.js` (same endpoints without `.php`; same rules and responses) |
| PHP sessions in a server folder | Signed login cookie (HttpOnly, SameSite=Lax, 12 hours) |
| MySQL `database.sql` | PostgreSQL `database.sql` (the old file is `legacy-php/database.mysql.sql`) |
| Photos saved in `uploads/concerns/` | Photos stored in the `concern_photos` table, served by `api/photo` only to people allowed to see the concern |
| Password hashes with `password_hash` | Same bcrypt hashes, so the demo accounts still work |

## Good to know
- Photos are shrunk in the browser before upload because Vercel limits a request to 4.5 MB. The server accepts up to 4 MB.
- Logging out removes the cookie. Because the cookie is a signed token, it also expires by itself after 12 hours.
- There is no login attempt limit. Add one if the site will be used publicly.
