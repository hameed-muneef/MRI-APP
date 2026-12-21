# Cloudflare Pages deployment

Cloudflare Pages has a 25 MiB limit per static asset. `npm run build:cloudflare` fails the build if any file in `dist` exceeds it.

1. Push the Cloudflare build changes to GitHub. In Cloudflare **Workers & Pages → Create application → Pages → Import an existing Git repository**, connect `hameed-muneef/Al-masira-Al-Rabbania` and select branch `main`.
2. Set framework preset **React (Vite)**, build command `npm run build:cloudflare`, and build output directory `dist`.
3. Set these build environment variables in the Pages project: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, and `NODE_VERSION=22`. Use the same Supabase publishable values as Netlify. Never use a Supabase secret key in a `VITE_` variable.
4. Deploy and test the `*.pages.dev` URL from an Egyptian connection without a VPN. Check `/` and `/admin`. Pages serves React routes such as `/admin` automatically because this project has no top-level `404.html`.
5. In Supabase **Authentication → URL Configuration**, set **Site URL** to the new Pages production URL and add that URL plus its `/admin` path to **Redirect URLs**. Keep the Netlify URL only if you still intend to use it.

Locally, `npm run build:cloudflare` produces the Cloudflare-ready `dist` folder using the Supabase URL in `.env.local`.

`public/_headers` adds baseline browser security headers to static responses,
including anti-framing, MIME-sniffing protection, a frame-ancestors-only Content
Security Policy, a referrer policy, and a restrictive permissions policy. Verify
the response headers on the deployed Worker URL; a successful build alone does not
prove that a host applied them.

## If the dashboard created a Worker

Workers Builds shows separate **Build command** and **Deploy command** fields instead of a build output directory. Set the build command to `npm run build:cloudflare` and keep the deploy command as `npx wrangler deploy`. The repository's `wrangler.jsonc` names the live Worker `al-rabaniyoon`, points static assets at `dist`, and enables SPA routing for `/admin`. The Worker name must match the Worker whose URL you open; otherwise Wrangler can publish to a different Worker. Save the build settings, push the configuration, and retry the deployment.

## Custom domain: alrabbaniyun.com

The app builds auth redirect links from window.location.origin, so no code change is needed. In Cloudflare, attach lrabbaniyun.com (and www) as Custom Domains on the Worker. In Supabase **Authentication > URL Configuration**, set Site URL to https://alrabbaniyun.com and add https://alrabbaniyun.com/** (and the www equivalent) to Redirect URLs. Keep the Resend SMTP sender on a verified lrabbaniyun.com address. Then test sign-up confirmation and password reset from the live domain.
