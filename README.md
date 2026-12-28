# FoodMela Admin website

A plain HTML, CSS and JavaScript panel in `public/`. There is no build step.

It uses the FoodMela backend (the `sabkuch-backend` Cloudflare Worker). `vercel.json`
forwards `/api/admin/*` and `/files/*` to it, so the backend needs no CORS change.

Sign in with an admin account of that backend.

`public/app.js`, `orders.js`, `refunds.js` and `riders.js` come from `server/public/`
in the app repository. Copy later fixes across.

Deploy: import the repository in Vercel. No settings are needed.
