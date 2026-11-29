# Deployment and one-time setup

The site deploys to GitHub Pages at `https://gulabi-gali.manishbisht.me`; the API deploys to a Cloudflare
Worker at `https://api.gulabi-gali.manishbisht.me`. Pushes to `main` deploy both (`.github/workflows/deploy.yml`).
Nothing here has been done yet: the steps below are the owner's, in order. Phase 2 added accounts (Clerk), a D1
database and two Durable Objects; the Durable Object classes are created by the `migrations` block in
`wrangler.jsonc` on the first `wrangler deploy`, with nothing to do by hand.

> **WARNING: never set `DEV_AUTH`, `DEV_AUTH_SECRET` or `VITE_DEV_AUTH` in production.** They turn on a
> sign-in that needs only a name: `DEV_AUTH=1` on the Worker enables `/api/dev/login` and accepts dev tokens,
> and `VITE_DEV_AUTH=1` bakes a name-only sign-in sheet into the site. They are for `wrangler dev`, tests and
> e2e only. Do not put them in `wrangler.jsonc`, a Worker secret or variable, a GitHub secret or the deploy
> workflow. Two guards back this up: a production build with `VITE_DEV_AUTH=1` fails unless
> `GG_ALLOW_LOCAL_API=1` is also set (`frontend/vite.config.ts`), and the Worker ignores dev tokens and
> answers 404 on `/api/dev/login` unless `DEV_AUTH` is exactly `1`.

## Owner checklist, in order

1. Cloudflare account, token and KV namespace (section 1, steps 1 and 2).
2. **D1** (section 1a): create the database, paste its id, apply the migrations (`0001` to `0008`, then `0010` and `0011`; there is no `0009`).
3. **Clerk** (section 1b): create the app, then set the Worker secrets.
4. GitHub `backend` environment and the API domain (section 1, steps 3 to 5); a run of the workflow on `main`
   deploys (dispatch it by hand: pushes do not start it at the moment, see **CI caveats** in section 3).
5. GitHub Pages and the `github-pages` secrets, including `VITE_CLERK_PUBLISHABLE_KEY` (section 2).
6. Optional: Cloudflare Web Analytics, the `VITE_CF_BEACON_TOKEN` secret (section 2c).
7. Optional: push notifications, `node scripts/vapid-setup.mjs` (section 2e).
8. Budget alerts (section 3).

## 1. Cloudflare Worker (`backend/`)

1. Create a Cloudflare account and an API token from the "Edit Cloudflare Workers" template. The app runs
   on the **Workers Free** plan, which is enough for a soft launch with a few friends. **Upgrade to Workers
   Paid ($5/month, the only paid item) before any public announcement**: on Free, Durable Object duration
   (about 13,000 GB-s a day, roughly 29 district-hours awake across the city) runs out after one busy
   evening, and the 100,000-requests-a-day cap is next. After upgrading, raise `REMIND_BUDGET` to `"300"` in
   `backend/wrangler.jsonc` (vars) and redeploy the Worker.
2. Create the KV namespace the cron job writes the city snapshot to, and paste the id it prints over
   `REPLACE_WITH_CITY_KV_ID` in `backend/wrangler.jsonc`:

   ```sh
   cd backend && npx wrangler kv namespace create CITY
   ```

3. GitHub repo, Settings, Environments, create `backend`, and add its secrets:
   - `CLOUDFLARE_API_TOKEN`: the token from step 1.
   - `CLOUDFLARE_ACCOUNT_ID`: Cloudflare dashboard, Workers, Account ID.

   The `deploy-api` job runs `wrangler deploy` on a run of the workflow on `main` and skips quietly while these
   are unset (see **CI caveats** in section 3: pushes to `main` do not start the workflow at the moment).

4. **The API domain.** `wrangler.jsonc` declares a custom domain,
   `routes: [{ pattern: "api.gulabi-gali.manishbisht.me", custom_domain: true }]`. Cloudflare creates the DNS
   record and certificate itself, but only if the **`manishbisht.me` zone is on Cloudflare** (the domain's
   nameservers point at Cloudflare). If it is not yet, the first `wrangler deploy` fails on the route. Until
   the zone is moved, comment the `routes` line out, set `"workers_dev": true` in `backend/wrangler.jsonc` (it is `false` on purpose), deploy, and use the `workers.dev` URL the deploy prints
   (`https://gulabi-gali-api.<account>.workers.dev`) as `VITE_API_BASE_URL` below. The site's CSP is built
   from `VITE_API_BASE_URL`, so it follows. Rate limits still apply there (the edge sets the connecting address on workers.dev too). CORS is keyed on the site's origin (not the API's), so it needs no
   change.
5. Check it: `curl https://api.gulabi-gali.manishbisht.me/health` returns `{"ok":true}`, and
   `/api/city` returns the snapshot. The 15-minute cron fills KV; until its first run `/api/city` fetches live.
   Its `festival` field is versioned: a page built before a festival existed throws on an id it does not know,
   so `/api/city` without `?v=` gives only the first six (Sankranti, Holi, Gangaur, Teej, Diwali, JLF), and New
   Year only to `?v=2` (`festivalForVersion` in `backend/src/festivals.ts`). Any future new festival id must go
   behind a version bump in the same way: the Worker deploys first, and old tabs stay open.

### 1a. The D1 database

Run these from `backend/`, in order:

```sh
npx wrangler d1 create gulabi-gali
```

Paste the `database_id` it prints over `REPLACE_WITH_D1_ID` in `backend/wrangler.jsonc`, commit it, then create
the tables in the real database (`migrations/0001_people.sql`: users, profiles, requests, matches, messages;
`0002_trust.sql`: trust and reports; `0003_posters.sql`: posters; `0004_client_errors.sql`: the error beacon's
reports):

```sh
npx wrangler d1 migrations apply gulabi-gali --remote
```

Do this before the first deploy that serves traffic: the API reads these tables. Later migrations are new
numbered files in `backend/migrations/`, applied with the same command.

### 1b. Clerk (sign-in)

1. Create an application at <https://dashboard.clerk.com>.
2. User & Authentication: turn **Email** on with **email verification code** as the method, and turn
   **Google** on.
3. Set the allowed origin to `https://gulabi-gali.manishbisht.me` (Clerk, Configure, Domains / allowed
   origins), so Clerk accepts sign-ins from the site. The Worker also checks that a token was minted for one
   of our origins.

   **Google's consent screen.** Signing in with Google on a production instance uses your own Google OAuth
   client (Google Cloud console, APIs & Services), and its consent screen asks for two links on the site's own
   domain. The application home page is `https://gulabi-gali.manishbisht.me` and the privacy policy link is
   `https://gulabi-gali.manishbisht.me/privacy/`: the in-app privacy note as a static page, made by the build
   from the same strings (`frontend/src/privacy/`).

4. From Clerk's API keys page, set two secrets on the Worker (from `backend/`):

   ```sh
   npx wrangler secret put CLERK_SECRET_KEY
   npx wrangler secret put CLERK_JWT_KEY < key.pem
   ```

   `CLERK_SECRET_KEY` is the `sk_...` key; the command asks for it. `CLERK_JWT_KEY` is the instance's PEM
   public key (API keys, "Show JWT public key", PEM): save it as `key.pem` and pipe it in as above, since the
   interactive prompt takes a single line and would cut the PEM off after its first. Delete `key.pem`
   afterwards. With the JWT key the Worker verifies tokens without calling Clerk; with only the secret key it
   fetches Clerk's key set and caches it. Set both. Without either, every token is refused and everyone is a
   ghost.

   Before the Worker has ever been deployed, `wrangler secret put` finds no Worker to attach the secret to:
   when it offers to create one, say yes (or deploy once first, then set the secrets). Secrets survive later
   deploys.

5. The publishable key (`pk_...`) goes to GitHub as `VITE_CLERK_PUBLISHABLE_KEY`, in section 2.
   The moderator: once you have signed in on the site, copy your Clerk user id (Clerk, Users, `user_...`) and
   set it as a Worker secret, `npx wrangler secret put ADMIN_USER_IDS`, as `clerk:user_...` (comma-separate
   more than one). Then `#/admin` on the site is the moderation page for that account, and a 404 for
   everyone else.

   > **Never put a `dev:` id (such as `dev:owner`) in the production `ADMIN_USER_IDS`.** Those belong to the
   > local name-only sign-in. The Worker ignores `dev:` ids unless `DEV_AUTH=1` as a second guard, but the
   > secret must only ever hold `clerk:` ids.

   **The cap and the waitlist.** `MAX_LIVE` in `backend/wrangler.jsonc` (default `"300"`) is how many residents
   the whole city shows at once; anyone more waits in line as a ghost and can leave an email. No email is ever
   sent by the site: when there is room, download the list from the admin page (Download waitlist CSV) and
   write to people yourself. Raise the cap by editing the var and deploying.

6. **A production instance needs DNS.** Clerk's development instance works anywhere, but a production
   instance only starts once its DNS records are in place: Clerk, Configure, Domains lists them. They are the
   **Frontend API** `CNAME` (`clerk.gulabi-gali.manishbisht.me` pointing at Clerk), the **email DKIM**
   `CNAME`s (so sign-in codes are not sent as spam), and any others it lists. Add each at the DNS host
   (DNS only, grey cloud, on Cloudflare) and wait for Clerk to show them verified before switching the site
   to the production `pk_live_...` key.
7. **Smoke check** once the site and the API are both up: sign in on the real site once, then confirm the
   API accepts the session. In the browser's developer tools, the Network tab shows a request to
   `https://api.gulabi-gali.manishbisht.me/api/me`; it must answer **200** with your id. A 401 means the
   Worker refused the token: check both secrets above, and that the site's origin is one Clerk allows.

## 2. GitHub Pages (`frontend/`)

1. Settings, Pages, Source: GitHub Actions.
2. Settings, Environments, `github-pages`, add the secret `VITE_API_BASE_URL`: the API origin, e.g.
   `https://api.gulabi-gali.manishbisht.me` (no trailing slash). The build job bakes it in as `VITE_API_URL`
   and into the page's Content-Security-Policy.
   A production build **fails** without it ("VITE_API_URL is not set"), so a site that points at a local
   Worker cannot ship by accident. To build against a local Worker on purpose (the e2e job, a local preview)
   set `GG_ALLOW_LOCAL_API=1`; `playwright.config.ts` already does.
3. In the same `github-pages` environment add the secret `VITE_CLERK_PUBLISHABLE_KEY`: Clerk's `pk_...`
   publishable key. The build bakes it in, which switches the site to Clerk sign-in. While it is empty the
   site builds in "none" mode: the city works, but everyone is a ghost and nobody can sign in.
4. Custom domain: Settings, Pages, Custom domain, `gulabi-gali.manishbisht.me` (`frontend/public/CNAME`
   already carries it). At the DNS host add `CNAME gulabi-gali -> <github-user>.github.io`. If the zone is
   on Cloudflare, set that record to DNS only (grey cloud) while GitHub issues the certificate. Then tick
   "Enforce HTTPS".

## 2a. Safety (phase 3): what to set and fill in

**Secrets and vars**

- `ADMIN_USER_IDS` (Worker secret): your own id as `clerk:user_...`, comma-separated for more than one. To find
  it, sign in on the live site once, then Clerk dashboard, Users, your user, copy the `user_...` id and prefix
  it with `clerk:`. Never a `dev:` id.
- `MAX_LIVE` (var, default `"300"`): residents shown at once; the rest wait in line. `MAX_IP_SOCKETS` (var,
  default `"24"`): live sockets from one address. Both are in `backend/wrangler.jsonc`; change and deploy.
- `REMIND_BUDGET` (var, `"24"`): subrequests, D1 calls included, one cron run may spend on meet-up reminders
  (`backend/src/meetups.ts`). Sized for the Workers Free plan (about 50 subrequests and 50 D1 queries a run,
  shared with the other cron sweeps); whoever does not fit is reminded on the next run. On the Paid plan (1000 a
  run) set it to `"300"`.
- Rate limits: `SOCKETS_LIMITER`, `SIGNIN_LIMITER`, `WRITES_LIMITER`, `ERRORS_LIMITER` and `COUNT_LIMITER` use
  namespace ids `51001`, `51002`, `51003`, `51004` and `51005`. They only have to be unique within the Cloudflare
  account; change them if something else uses them.

**The first verified member.** Nobody can send requests until someone is verified, and an invite needs a
verified member to give it. After the first deploy, sign in, open `#/admin`, look yourself up and press
Verify. That gives you 2 invite codes, and everything after flows from invites.

**Migrations.** `0002_trust.sql` is frozen once it is deployed: never edit it. New schema goes in `0003` and
later, and stays additive.

**Local dev after pulling phase 3.** Run `rm -rf backend/.wrangler/state` once (the local D1 and Durable Object
state from phase 2 does not match the phase 3 tables), then apply the migrations again as under Local
development.

**The waitlist.** People who find the city full can leave an email. Nothing is sent from the site: download the
CSV from the admin page and write to them by hand when there is room. The cron deletes each email 90 days after
it was left (the form and the privacy note say so).

**Account deletion and Clerk.** `DELETE /api/me` erases everything in Gulabi Gali, but the Clerk sign-in account
itself is not deleted: that takes the Clerk Backend API and `CLERK_SECRET_KEY`, which the Worker holds but does
not use this way. The privacy note and the delete step tell people their sign-in email stays with Clerk and to
write to `{OWNER_CONTACT}` to have it removed: delete that user in the Clerk dashboard (Users) when they do. A
possible later step is to call Clerk's delete-user endpoint from `deleteAccount` (`backend/src/account.ts`).

**Chats and deletion.** When a chat ends (an unmatch, a block, or either person deleting their account), its last
30 messages are held for 30 days so the other person can still report it, then the cron erases them. The privacy
note and the delete screen say so. Deleting an account also keeps a small tombstone row where something must be
remembered (a ban, a hide, a mute, a 14-day request cooldown), so none of those can be escaped by deleting.

**Fill in before launch**

- `{OWNER_CONTACT}`: the contact in the privacy note and the delete step (`privacyContact`, `privacyDelete` and
  `deleteWhat` in `frontend/src/i18n/strings.ts`, both languages). Replace it with a real email or handle; `grep -n
OWNER_CONTACT frontend/src/i18n/strings.ts` must find nothing afterwards (the tests do not name it). The deploy
  workflow's `check` job fails on `main` while the placeholder is still there, which holds back the whole
  release (the API and the site).
- The word list (`backend/src/filter/words.ts`) needs a review by a native Hindi and Hinglish speaker.

**Pre-launch safety checklist**

- [ ] `ADMIN_USER_IDS` holds only `clerk:` ids, and `#/admin` is a 404 for a second account.
- [ ] Clerk restrictions, if your plan has them (Clerk, Configure, Restrictions): block email subaddresses
      (`name+1@…`) and disposable email domains, so one person cannot make a pile of accounts.
- [ ] `DEV_AUTH`, `DEV_AUTH_SECRET` and `VITE_DEV_AUTH` are set nowhere in production.
- [ ] You verified yourself on the admin page and an invite code redeems for a second account.
- [ ] A ban stops existing invite codes: verify a test account, note one of its unused codes, ban it on the admin
      page, and check the code no longer redeems for a third account (and the ban closed its open reports).
- [ ] `{OWNER_CONTACT}` is filled in and the privacy note reads correctly in both languages.
- [ ] A native speaker has reviewed the word list.
- [ ] File a report from a test account, see the evidence on the admin page, close it, and check the evidence is gone.
- [ ] Block a test account both ways: neither sees the other, and a delete of one leaves the other's block intact.
- [ ] Delete a test account, and check the sign-in then gives a blank profile.
- [ ] `MAX_LIVE` is set to what you want, and the full-city card and waitlist work (admin CSV downloads).
- [ ] Rate limits answer 429 with `Retry-After` on the real domain (the edge sets the connecting address).
- [ ] **On the first real deploy, check the bench keep-awake:** two accounts sit at one bench and talk, then
      leave both clients idle (no typing, no moving) for at least 3 minutes before one reports the other: the
      report must carry the recent lines. If the transcript is empty, the district slept and the keep-awake
      timer is not holding it (see section 3). The fallback then (not built; only if this check fails) is to
      persist each bench's transcript in the district object's SQLite storage with a 10-minute TTL, swept by
      its alarm, instead of keeping it only in memory.
- [ ] Budget alerts are on (section 3).

## 2b. Phase 4 (posters and the extras): what changes at deploy

**Nothing new to set.** Phase 4 adds no secret, var, binding or Durable Object class: `wrangler.jsonc` is
unchanged. The poster pin limit (5 a day per account) is a D1 counter, like the phase 3 per-account limits, and
pins also pass through the existing `WRITES_LIMITER`. Posters are text only: no images, so no storage bucket.

**Migration `0003_posters.sql`.** It adds the `posters` table and `reports.poster_id`; `poster_owners` (a 7-day
memory of who pinned a poster that came down, filled by a trigger on every delete from `posters`, so a block from
a poster that went meanwhile still works); and a random `handle` on each `blocks` row (the block list shows that,
never the blocked person's id). Additive like `0002`. The
deploy job applies it before the Worker that needs it ships (see section 3); by hand it is the same
`npx wrangler d1 migrations apply gulabi-gali --remote` from `backend/`. Once deployed it is frozen: new schema
goes in `0004` and later.

**Moderating posters.** Poster reports come into the admin page's queue with the other reports about the
poster's owner, showing the poster's text, district, wall and time. **Take the poster down** removes it from
every wall at once and closes every open report on it; banning the owner takes all their posters down too.
Three reports on one poster from verified members whose accounts are at least a week old hide it on their own
until you act; reports from anyone else are queued but do not hide it. Each poster report says whether its
poster is up, hidden or gone. A hidden poster still counts toward its owner's two; they see it greyed on their
own walls and can take it down, and nobody else sees it. **Dismissing** its last open report puts it back up on
every wall (unless you actioned one of its reports: then it stays hidden until it expires or comes down).
Expired posters, and the 7-day memory of who pinned posters that came down, are deleted by the same 15-minute
cron as everything else.

**The public poster list is edge-cached.** Signed out, `GET /api/districts/:id/posters` is served through the
Cache API for 30 s per district (keyed by district on the API's own origin, the `API_ORIGIN` var in `backend/wrangler.jsonc`, whatever the query string), so it cannot
be used to hammer D1. A change drops the entry at once in the location that made it; elsewhere a hidden or removed
poster drops out within the 30 s. On a `workers.dev` route the Cache API does nothing (every call reads D1); on the
custom domain it works. If you move the API to another domain, change `API_ORIGIN` with it (unset, the key
falls back to the request's own origin).

**The extras need nothing at deploy.** Autos, the metro ride, street animals, processions, the kite fight and
the bandar run in the page only and are not sent to the Worker (an auto driver's moves carry a flag, so the
district allows auto speed). They cost no Worker requests, D1 or Durable Object time beyond the moves people
already send.

**Pre-launch checks for phase 4**

- [ ] From a verified test account, pin a poster with a time on a Walled City wall; a second browser in the
      same district sees it appear without a reload.
- [ ] Report it from another account, see it on the admin page with its text and wall, take it down, and check
      it leaves the wall in the second browser and the report is closed.
- [ ] Hide a test poster with three week-old verified reporters (or set `hidden = 1` on its row): its owner sees
      it greyed and can take it down; dismissing its reports on the admin page puts it back up.
- [ ] Block from a poster card, then take that poster down from its owner's account before confirming: the
      block still goes through, and the blocker's block list shows only the first name.
- [ ] Look at the Galta bandar on a phone, near Jantar Mantar with a safa or cap on (its rooftop run has only
      been checked in tests), and switch it off with the 🐒 chip.
- [ ] Drive an auto with two accounts in the district: the other sees the driver sitting in an auto.

## 2c. Launch readiness: link preview, analytics and errors

**Link preview.** `frontend/index.html` carries the description, Open Graph and Twitter tags that Instagram,
WhatsApp and X read when someone shares the link, with `og:url` and `og:image` as absolute URLs on
`https://gulabi-gali.manishbisht.me/`. The image is `frontend/public/og/default.jpg` (1200x630, a real render of
the Walled City with no one in it; see the place previews below). `npm run og-image -w frontend` still makes the
home-screen icon `apple-touch-icon.png` (and the old `og.png`, which nothing points at now but a place preview
made before its pictures exist: it has characters in it). If the domain changes, change the URLs in `index.html`
and `SITE_URL` (`frontend/src/ui/inviteShare.ts`) with it. After deploying, paste the link into a WhatsApp chat to
yourself, or Facebook's Sharing Debugger (Instagram uses the same scraper), to see the card; both cache a card for
a while, so a changed image can take a day to show.

**Place previews (`/p/<district>/<place>/`).** "Bulao" and the map share `https://gulabi-gali.manishbisht.me/p/
<district>/<place>/`, a small static page per place that the build makes (`frontend/src/preview/`, emitted by
`vite.config.ts` into `dist/p/…/index.html`) from the district definitions, so a new district or landmark gets its
pages with nothing to do. Its tags give the card the place's name ("Hawa Mahal · Gulabi Gali"), one line about it
and its picture; a person who opens it goes straight on to `/?at=<district>:<place>` (by a script: a crawler that
followed a `<meta refresh>` would draw the home page's card instead), and the city opens there after Padharo!.
Old `?at=` links still work. Anything else under `/p/` is GitHub Pages' usual 404. The pictures are
`frontend/public/og/<district>-<landmark>.jpg` (each landmark), `<district>.jpg` (its benches, tapris, poster
walls, metro and viewpoint) and `default.jpg`, all 1200x630 JPEGs of about 30 to 70 kB with no one in them (the
player, the characters and other people are hidden for the shot). A place whose picture is missing (a new
district or landmark) uses its district's, else `default.jpg`, until they are made. To make them again (after a
district or landmark is added, or the city's look changes), on a Mac with Chrome:

```sh
npm run og-images -w frontend                  # every picture (a couple of minutes)
npm run og-images -w frontend -- galta         # only those whose file name holds "galta"
```

It builds the site with test hooks, opens each place's link at 1200x630 at golden hour with the HUD hidden, steps
back to take the landmark in, and writes the JPEGs. A landmark that needs another angle gets a line in `FRAMING`
in `scripts/og-images.mjs` (`OG_FRAME='{"turn":960,"back":1500,"up":-100,"zoom":3}'` tries one without editing).
Look at every picture before committing them (`src/preview/pages.test.ts` checks the size and that no stray file
ships), then deploy as usual: the pages pick the pictures up at build time.

**Cloudflare Web Analytics (optional, cookieless).** Page views and visitors, with no cookie and nothing stored
on the phone. In the Cloudflare dashboard: Analytics & Logs, Web Analytics, Add a site, enter
`gulabi-gali.manishbisht.me`, and choose the JavaScript snippet (not automatic setup: the site is on GitHub
Pages, not proxied by Cloudflare). Copy the `token` value out of the snippet (a 32-character hex string) and add
it to the `github-pages` environment as the secret `VITE_CF_BEACON_TOKEN`. The next build puts the beacon
(`https://static.cloudflareinsights.com/beacon.min.js`) in the page and adds exactly two hosts to the CSP:
`static.cloudflareinsights.com` to `script-src` and `cloudflareinsights.com` to `connect-src`. Without the
secret (and always in dev and e2e) there is no beacon and the CSP is unchanged. The privacy sheet follows the
same switch (`__GG_ANALYTICS__`, `src/buildFlags.ts`): only a build with the token has the line saying that
Cloudflare, an outside company, counts the visits, without cookies. Numbers show in the same Web
Analytics page, usually within minutes.

**Where errors show.** The page reports what breaks on people's phones to the Worker's own
`POST /api/errors` (window errors, unhandled promise rejections, a lost WebGL context, and the React
crash screen): never a third-party service. A report holds the error message and the first 1 kB of its stack,
where it was caught, mobile or desktop and whether it was inside Instagram or Facebook, the build's git short
sha and the district: no account id, name, email or typed text, and URLs lose their query strings (the
Worker scrubs them again). A page sends at most 5, each distinct error once. The Worker takes 20 a minute per
address and bodies of at most 4 kB, keeps them in D1 (`client_errors`, migration `0004`) and the 15-minute cron
deletes them after 14 days. The per-address limit is asked of the `ERRORS_LIMITER` rate-limiting binding first
(namespace `51004` in `backend/wrangler.jsonc`, 20 a minute; nothing to create, it ships with the Worker), so a
flood is refused before anything is written to D1; then a D1 count per address, then a city-wide ceiling of 300
stored reports an hour from all addresses together (`ERROR_GLOBAL_LIMIT`). With the 14-day purge that keeps the
table to about 100,000 rows at the very most; past the ceiling reports are refused (429) until the hour turns, so
in a real outage the admin page still has the hour's worth to group. Read them on the admin page (`#/admin`), section **Errors**: the 20 most frequent
errors, each with its count, when it was last seen, the browser kinds it came from, the build, the district
and a sample stack (Refresh asks again). Nothing new to set: no secret, var or binding.

**Pre-launch checks for launch readiness**

- [ ] Share the live link in a WhatsApp chat and an Instagram DM to yourself: the card shows the street image,
      the title and the description.
- [ ] With `VITE_CF_BEACON_TOKEN` set, open the site and see a visit in Web Analytics; the browser console shows
      no CSP error.
- [ ] Open the admin page and see the Errors section (empty is fine). To see one arrive, run
      `Promise.reject(new Error('launch check'))` in the browser console on the city page.
- [ ] Open the site fresh (a private window) on a phone: the three-step hint shows once after Padharo! and
      not again after a reload.

## 2d. Who's here and links to a place

**The welcome screen's count.** `GET /api/count` (public, no sign-in) answers `{ "people": n }`: how many
residents others can see in the city now. Only the gate's live slots count, so never a ghost, someone hidden or
banned, someone waiting in line, or someone whose last socket just closed. Below 3 it says 0 (the page says
"Abhi shaant hai — pehle aao"), 3 to 9 as they are, and from 10 a multiple of 5 rounded down (the page shows
"10+"). One number for the city: no names, ids or districts. Each Cloudflare location keeps the answer in its
edge cache for 30 s (one GateDO read per location per 30 s, shared by misses that land together); browsers keep
no copy. Per address it goes through
the `COUNT_LIMITER` rate-limiting binding (namespace `51005` in `backend/wrangler.jsonc`, 300 a minute, since Indian
carriers put many phones behind one address at launch; nothing to create, it ships with the Worker). The page asks on the welcome screen and every 30 s while it shows; a
failure just leaves the line empty. Deploy the Worker before the site, as always: until then the line stays
empty.

**Links to a place ("Bulao").** Landmark cards, the bench panel (both as a share icon) and every row of the map's
place list have a "Bulao" button: the phone's share sheet (or, without one, the clipboard) with a short line and
`https://gulabi-gali.manishbisht.me/p/<district>/<place>/`, the place's preview page (see "Place previews"
above), which draws a card with the place's name and picture and forwards to `/?at=<district>:<place>`. The link
names a place and nothing else, never who sent it. Opening it shows the welcome screen as usual; after Padharo!
the city opens in that district with the visitor standing at the place, and the `at` part leaves the address bar.
A place a district does not have opens at the usual spawn. Older `?at=` links keep working. Nothing to set.

**Pre-launch checks**

- [ ] Open the site with nobody on: the welcome screen says "Abhi shaant hai — pehle aao". With three phones in
      the city (visible, not ghosts), it says "3 log abhi gali mein" within 30 s.
- [ ] On a phone, open a landmark card, press Bulao and send the link to yourself on WhatsApp; open it, press
      Padharo! and land by that landmark with its card up.

## 2e. Push notifications (requests and messages)

A resident can tick "Naye messages pe batao" in their profile sheet. Then, while Gulabi Gali is shut on that
device (no inbox socket open), a new request or message makes the phone show **"Gulabi Gali"** over **"Ek nayi
request"** or **"Ek naya message"** (in English if they use English). Never a name, never what was said: the
push carries only `{t, lang}`, encrypted to that browser (a meet-up reminder adds its poster's place, which the
phone never shows: a tap opens the city there). Tapping a request or message opens the inbox. At most one push a minute
and ten an hour per person; anything past that waits for the inbox. It is not offered inside Instagram's
in-app browser, nor on an iPhone outside an installed home-screen app (the sheet says how to add it).

**Owner step: the VAPID keys.** Without them push is off everywhere (no switch on the site, and the Worker
sends nothing). From the repo root, signed in to both `wrangler` and `gh`:

```sh
node scripts/vapid-setup.mjs
```

It makes a new P-256 key pair in memory and pipes the private key (a JWK) into the Worker secret
`VAPID_PRIVATE_JWK` (`wrangler secret put`, run from `backend/`) and the public key into the GitHub secret
`VITE_VAPID_PUBLIC_KEY` of the `github-pages` environment (`gh secret set`). It prints neither, and writes
nothing to disk. If the Worker step fails, GitHub is left alone; if the GitHub step fails, run it again (a fresh
pair replaces both). Never paste either key anywhere else, and never put them in `wrangler.jsonc`.

Then, in this order, by hand (CI will not do it for you; see **CI caveats** below):

1. Nothing to deploy for the secret: `wrangler secret put`, inside the script, already deploys a new version of
   the Worker carrying it.
2. Migration `0006_push.sql` on the remote database, if it is not there yet (a no-op if it is), from `backend/`:
   `npx wrangler d1 migrations apply gulabi-gali --remote`. Deploy the Worker (`npx wrangler deploy`) only if
   its code changed since the last deploy.
3. Rebuild the site, which bakes the public key in: dispatch the `pages` workflow on `main`, from the Actions
   tab (pages, Run workflow, branch `main`) or with
   `gh api -X POST repos/<owner>/<repo>/actions/workflows/<id>/dispatches -f ref=main` (`<id>` is the number
   `gh api repos/<owner>/<repo>/actions/workflows` lists for `deploy.yml`; the file name `deploy.yml` works too).

`VAPID_SUBJECT` (a var in `backend/wrangler.jsonc`, the site's URL) names the sender to the push services;
nothing to change.

Running the script again replaces the keys: every existing subscription stops working at once, and each device
subscribes again by itself the next time the new site opens there (no prompt, the permission stays).

Subscriptions are removed when the person switches it off, signs out or deletes their account, and when the
push service answers 404 or 410 (the browser dropped it). The Worker only posts to the browsers' own push
services (FCM, Mozilla, Apple, Windows); any other endpoint is refused.

**Pre-launch checks**

- [ ] After the script, the migration and the dispatched site build: on Android Chrome, sign in, open Profile and tick "Naye
      messages pe batao"; allow notifications.
- [ ] Close the tab. From a second account, send that resident a request: the phone shows "Gulabi Gali · Ek
      nayi request", with no name. Tapping it opens the site; after Padharo! the Mulaqaatein sheet is open.
- [ ] Open the site in Instagram's browser: the profile sheet explains why there are no notifications there.
- [ ] Sign out on the phone, then send another request: nothing arrives.

## 2f. Postcards, Sankranti, Galta Ji and real phones: what changes at deploy

Nothing to set, no secret, no migration. Deploy in the usual order: the Worker (`npx wrangler deploy` from
`backend/`), then dispatch the `pages` workflow.

- **The Worker** learns the seventh district, `galta`, and the 14th stamp, `galta-ji` (appended, so a page from
  before still sends its 13 and is accepted). The Worker must go first: an older Worker refuses a whole stamp
  upload that holds `galta-ji`. For the same reason, **to roll back, roll back the site first, then the Worker.**
- **The service worker** (`sw.js`) is now registered for every visitor, not only for those who switch on
  notifications, so phones can install the site to the home screen. It has no fetch listener and caches nothing:
  every request still goes straight to the network, and `/p/` pages are untouched by it.
- **Sankranti** (13–14 January 2027) needs nothing: `sankranti` is one of the first six festival ids, so every
  page, old or new, already gets it from `/api/city`.
- **Link-preview pictures** are committed JPEGs (`frontend/public/og/`); the site build only copies them. Run
  `npm run og-images -w frontend -- <name>` on a Mac only when a place's look changes, and look at what it made.

**Real-phone checks**

- [ ] Android Chrome: after two minutes in the city, the hint "Gulabi Gali ko home screen pe rakho" shows once;
      Rakho installs it; opening it from the home screen opens the city full-screen with no hint.
- [ ] iPhone Safari: the same hint says where Share → "Add to Home Screen" is; Share → Add to Home Screen works.
- [ ] Inside Instagram: the welcome screen's note "⋯ ya ⋮ dabao, browser chuno"; photo mode → Postcard → the
      picture alone with "Tasveer pe der tak dabao aur save karo"; press and hold saves it to the gallery.
- [ ] In Chrome on Android: Postcard and the Darshan list's "Card banao" open the share sheet; Instagram Stories
      takes the 1080×1920 picture whole.
- [ ] Paste `https://gulabi-gali.manishbisht.me/p/galta/galta-ji/` into WhatsApp (and Facebook's Sharing
      Debugger): the card shows "Galta Ji", a line about it and the temple's picture; tapping it lands by the temple.
- [ ] On a cheap Android phone, take the bus to Galta Ji: it opens, the kunds stop you at their edge, the
      climb to the Surya Mandir viewpoint works, and walking stays smooth.

## 2g. Emotes others can see: what changes at deploy

Nothing to set, no secret, no migration. Deploy in the usual order: the Worker, then the `pages` workflow.

- **The Worker** learns one district-socket frame, `emote`, and starts passing emotes on. Until the site is
  out nobody sends one. A page from before the site build that is sent one ignores it (an unknown frame falls
  through its handlers; `frontend/src/net/emoteCompat.test.ts`), so the order does not matter for safety.
- **The site against a Worker from before emotes** (a rollback of the Worker alone): each emote a resident
  sends is answered `invalid`, as any unknown frame is, and five in a row with no other frame between would
  close the socket (it reconnects). A walking page's moves come between, but **to roll back, roll back the site first, then the Worker**, as in 2f.
- **Later emote kinds need no order.** From this Worker on, a kind it does not know is a good frame that is
  quietly dropped, never a strike, and a page draws only the kinds it knows: a new kind can ship site first
  or Worker first.
- No Durable Object time is added while nobody emotes; an emote costs one message in, a small write to the
  socket's attachment, and one small message out per socket in range; if the sender has a move waiting, the district sends the
  waiting batch of moves early so the start point arrives first (one extra pass over the sockets, at most 42 a
  minute per sender). No timer, no alarm, no storage.

## 2h. The city answers back (cricket, touchables, Swaad, shows, emotes): what changes at deploy

Nothing to set, no secret, no migration, no new binding. Deploy in the usual order: the Worker
(`npx wrangler deploy` from `backend/`), then dispatch the `pages` workflow. This release ships together with 2g.

- **The Worker changes only for emotes** (2g): one new district-socket frame. Worker first, so a resident's
  first emote is passed on rather than answered `invalid`.
- **Everything else is the site alone.** Gali cricket, the things you can touch, Jaipur ka Swaad and the street
  shows are drawn and decided on the page and kept in `localStorage` (`gg-cricket-best`, `gg-tasted`,
  `gg-shows-seen`): no request, no socket frame, no row. The cricket game and the shows are lazy chunks.
- **"Aaj ka Darshan" has five more kinds of goal** (`cricket`, `touch`, `swaad`, `show`, `emote`). The server
  never learns which goal a day had, only that the day was done, so it needs nothing. Adding kinds reshuffles
  which goal falls on which day (thirteen kinds now, not eight). For as long as a phone holds a page from before
  this release, that page and a fresh one can name different goals for the same day; either way the day counts
  once, and the streak is the server's. It ends at that phone's next load.
- **New link-preview pages**: `/p/<district>/cricket/` for the three districts with a pitch (and the shows'
  `/p/<district>/show-<kind>/`). They use the district's picture; no `og-images` run is needed.
- **To roll back, roll back the site first, then the Worker** (the emote frame, as in 2g). Rolling back the site
  alone is always safe: an older page ignores `gg-tasted`, `gg-shows-seen` and `gg-cricket-best`, and they are
  there again when the release returns.

**Real-phone checks**

- [ ] Play gali cricket by touch on a real phone (Walled City, a few steps east of where you arrive): "Cricket
      khelo", tap to swing. A well-timed tap can be a six; the bat's sound is in time with the tap; the innings
      ends and "Ek aur baari" starts another. Try it on the cheapest phone to hand as well.
- [ ] Listen to each show's tune with the sound on: the kathputli (Walled City or Amer), the ravanhatta (MI Road
      or Nahargarh), and the dancers in University in the evening (an hour before sunset to two hours after).
      Each should sound like music, sit over the city sounds without clipping, and stop when the tab is hidden.
- [ ] Emote between two phones signed in as two residents standing near each other: "Mood dikhao" → "Naacho" on
      one shows over that person on the other; "Baith jao" stays until they walk. As a guest on a third phone:
      their emote plays on their own screen only.
- [ ] Ring the bell at Galta Ji and work a hand pump: one soft ring, water for a moment.
- [ ] "Chakho" at any chai tapri: the card fits beside the joystick, and the dish is in "Jaipur ka Swaad".
- [ ] On a 360 px wide phone, stand by a tapri and open the emote wheel: nothing covers "Chakho" or "Baitho".

## 3. Budget alerts

Cloudflare dashboard, Notifications, Add:

- **On Workers Free:** there is no bill to run up; a limit that is hit just refuses requests until the daily
  reset. Watch Workers & Pages, Overview, for requests and Durable Object duration close to the daily caps:
  that is the sign to upgrade.
- **On Workers Paid:** add a **Billing: usage-based billing** alert set a little over the plan's base, so a
  runaway loop emails you before it costs anything real.
- **Workers: usage** (requests and CPU) notification for `gulabi-gali-api`.

The city snapshot is one cron every 15 minutes plus cached reads (`cache-control: public, max-age=300`). Phase 2
adds Durable Object requests and duration (live sockets; hibernation means an idle district costs almost
nothing), D1 reads and writes, and Worker requests for the API, so watch those on the same dashboard.

Bench chat is kept only in the district object's memory, by design. While a bench has a line from the last ten
minutes, a timer keeps its object from hibernating, so a report can still carry them; but every deploy restarts
every object, and the runtime may evict one anyway. Nothing about it needs backing up, and a deploy in the middle
of an evening empties every bench's last ten minutes (and the memory of who sat where).

**Migration `0007_rsvp.sql` (meet-ups).** It adds `rsvps` ("Main aaunga/aaungi" on a poster) and the triggers
that delete them with their poster, on a hide, a ban or a block. Apply it before the Worker that needs it ships:
the Worker's poster list reads `rsvps` for every poster, so a Worker deployed first answers every wall with an
error. Do it by hand (see **CI caveats**), from `backend/`: `npx wrangler d1 migrations apply gulabi-gali
--remote`, then `npx wrangler deploy`, then dispatch the `pages` workflow (section 2e, step 3). Once deployed it
is frozen: new schema goes in `0008` and later. The meet-up reminder rides on the push setup above (no new
secret) and on the existing 15-minute cron; a tap on it opens the city at the plan's poster.

**Migration `0008_ban_push.sql`.** A trigger: a ban deletes the person's push subscriptions. Additive and
harmless to run before or after the Worker; apply it the same way (`npx wrangler d1 migrations apply gulabi-gali
--remote` from `backend/`).

**Migration `0010_friends.sql` (friends and "Chai pe bulao").** It adds `friends`, `friend_requests`,
`friend_settings` and `chai_invites`, and the triggers that end a friendship with its match, a block, a hide or a
ban. There is no `0009` migration (the number went unused). Apply it before the Worker that needs it ships (the friends routes and an
account deletion read these tables): from `backend/`, `npx wrangler d1 migrations apply gulabi-gali --remote`,
then `npx wrangler deploy`, then dispatch the `pages` workflow. The invite push rides on the push setup above
(no new secret), and the 15-minute cron sweeps old asks and invites in one more D1 call.

**Migration `0011_today.sql` ("Aaj ka Darshan").** It adds `user_today` (a resident's last done IST day, run and
best). It depends on nothing after `0008`. Apply it before the Worker that needs it ships (`/api/me` and an
account deletion read it): from `backend/`, `npx wrangler d1 migrations apply gulabi-gali --remote`, then
`npx wrangler deploy`, then dispatch the `pages` workflow. No secret, no cron, no push.

**CI caveats.** The `deploy-api` job applies the migrations and deploys the Worker only when the `backend`
environment holds `CLOUDFLARE_API_TOKEN` (and `CLOUDFLARE_ACCOUNT_ID`); without them its steps skip quietly and
the job still reports success, so a green run has deployed nothing to Cloudflare. And pushes to `main` do not
start the workflow at the moment: GitHub records the push but creates no check suite for it (the workflow is
active and valid; this is a repository or account setting to look at, under Settings, Actions). Until that is
sorted, after a push to `main`: apply any new migration and `npx wrangler deploy` from `backend/` by hand, then
dispatch the `pages` workflow by hand to build and publish the site.

When it runs with the token (see **CI caveats**), the deploy job applies D1 migrations (`wrangler d1
migrations apply gulabi-gali --remote`) before it deploys the Worker, and on `main` the Pages build waits for
that job, so the frontend never ships ahead of the API it talks to. By hand, keep the same order: migrations,
then the Worker, then the site. Keep every migration additive (new tables, new columns with defaults, new indexes), so the Worker still
running between the two steps works against the migrated database.

## Local development

- Node 22 or later (wrangler's floor); `.nvmrc` pins the version CI uses.
- `npm ci` at the repo root.
- `npx wrangler d1 migrations apply gulabi-gali --local --cwd backend`: creates the local tables (once, and after
  each new migration).
- After pulling phase 3, run `rm -rf backend/.wrangler/state` once, then the migrations command above. After
  pulling phase 4 only the migrations command is needed (`0003` is additive). `0003` was edited in place before
  it was ever deployed (the poster tombstones and block handles): a local database that applied an earlier
  `0003` will not apply it again, so reset it once (`rm -rf backend/.wrangler/state`, then the migrations
  command).
- After pulling the launch-readiness work, run the migrations command once more: `0004` (the error beacon's
  table) is additive.
- After pulling the meet-ups work, run the migrations command once more: `0007` (`rsvps` and its triggers) is
  additive.
- After pulling the friends work, run the migrations command once more: `0010` (friends, asks, switches and
  invites for chai) is additive.
- After pulling "Aaj ka Darshan", run it once more: `0011` (`user_today`) is additive.
- `npm run dev -w backend -- --var DEV_AUTH:1`: the Worker on `http://127.0.0.1:8787`, with name-only dev
  sign-in. Without the var the API answers 401 to everything but `/api/city`, `/health`, the word list, the
  waitlist, each district's poster list (`/api/districts/:id/posters`, public by design) and the live sockets,
  which then treat you as a ghost.
- `VITE_DEV_AUTH=1 npm run dev -w frontend` shows the dev sign-in sheet. Never for a production build.
- `npm run dev -w frontend`: Vite on `http://localhost:5173`, which talks to `127.0.0.1:8787` by default.
- `npm test`: protocol-copy check plus both workspaces' unit tests.
- `cd frontend && npx playwright test`: every e2e spec, starting the Worker and a production build of the site.
- `node scripts/fake-residents.mjs 60 walled-city`: 60 dev-signed-in residents wandering one district, for
  stress checks; local Worker with `DEV_AUTH=1` only.
- `npm run test:device`: the phone-performance measurement, see [device-performance.md](./device-performance.md).
