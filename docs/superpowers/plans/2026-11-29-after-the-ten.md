# After the Ten — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Steps use checkbox syntax.

**Goal:** The ten improvements that follow `2026-11-26-next-ten.md`, approved by the owner on 2026-11-29 ("Write it
up as the next plan"). They make the city busier, give people a reason to come daily and to turn up at the same
moment, widen who feels at home, and put the moderation tools in place that the social features need.

**Depends on:** both waves of `2026-11-26-next-ten.md` being live (limbs, the lighter build, the night city, shared
games), and a check on a real cheap Android phone, which has not happened yet.

**Architecture:** Builds on the live app (seven districts, 14 stamps, 13 daily-goal kinds, emotes protocol; migrations
0001–0008, 0010, 0011; whatever wave 2 adds as 0012+). The Worker is on the Free plan unless the owner upgrades:
every server-side task says what it costs and what it needs. Deploy order: migrations by hand, Worker, then the
`pages` workflow. Roll back the site first.

## Order

Wave A (with or right after wave 2 of the previous plan): **10 safety and moderation**.
Wave B: **1 busier streets**, **7 events with a time**, **4 a small story**.
Wave C: **2 weather you can feel**, **6 leaderboards without names**, **9 Devanagari and English**.
Wave D: **5 your own corner**, **3 inside places**.
Last, only on the owner's explicit go-ahead: **8 voice at a tapri**.

Tasks 7 and 8 MUST NOT start before Task 10 is live.

## Global Constraints

- Phones first (360×740) and desktop without the joystick; `hud.spec.ts` bounds; ≥ 10 px slack for CI fonts;
  buttons ≥ 44 px.
- Bilingual copy (Hinglish default + English; Task 9 adds Devanagari): original, warm, gender-inclusive, respectful
  of faiths, vendors, performers and communities.
- No per-frame allocations; instanced/merged meshes; dispose on district change; `prefers-reduced-motion`; tier 0
  thinner; sounds through the master bus; test hooks only behind `VITE_TEST_HOOKS`; the bundle guard in
  `scripts/check-no-test-hooks.mjs` stays green (main ≤ 225 kB gzip): new features are lazy chunks.
- Privacy: ghosts, hidden and blocked people never shown, counted per person, notified or reachable; nothing names
  or locates a person who did not choose it; minors are not a target audience and nothing invites personal details.
- Old pages and old Workers must not break: protocol additive, lists append-only, new schema only in new migrations.
- Unit tests pass at 12:00 and 22:00 IST (`npm run test:hours`); e2e default to solar noon and pin anything else.
- Gate: lint, `npm test`, the production build, `check:test-hooks`, the touched e2e specs; the controller runs the
  full suite in the CI image before every deploy.

## Review Focus

1. Anything that puts strangers together (7, 8, and wave 2's shared games) without a way to mute, block, report
   and have the report acted on.
2. Frame rate on a cheap phone as streets get busier (1, 2, 3).
3. Server cost on the Free plan: Durable Object time, D1 rows, per-request fan-out, cron work.
4. Copy and depiction: festivals, weather hardship, children at play, homes and interiors, script and language.

---

### Task 10: Safety and moderation round (Wave A)

- The admin page gains a working queue: open reports newest first with the evidence the reporter saw, the reported
  person's recent reports and blocks received (counts), and one-tap actions: dismiss, warn, mute for 24 h, hide,
  ban, each with a required reason and an audit row. Works on a phone.
- An alert to the owner when reports spike (e.g. 3 in an hour, or 2 against one person): through the existing push
  path if VAPID is set, else an email-free fallback (a banner on the admin page and a daily digest line).
- In the city: "Report" and "Block" reachable in two taps from every place a person appears (card, chat, bench,
  shared game, emote toast); a muted person's messages, emotes and game invites reach nobody; a short, kind line
  tells a muted person why and for how long.
- A written runbook in `docs/moderation.md`: what to do for harassment, sexual content, self-harm mentions,
  suspected minors, threats; what is logged and for how long; how to export a person's data and delete it.
- Schema in a new migration; rate limits on every new write; no new personal data stored beyond what reports hold.

### Task 1: Busier streets (Wave B)

- Ambient people who are not characters: vendors with a call (synthesized, sparse), children playing (hopscotch,
  a rolling tyre, marbles) on side lanes only, cycle-rickshaws and scooters passing along the carriageway on fixed
  loops that stop for the player, a sweeper in the morning, an evening crowd near tapris.
- Instanced with the limbs rig; a per-district budget by tier (tier 0: a handful); none within 3 m of a spawn or
  arrival spot; no collisions that can trap the player; vehicles never run anyone over (they stop, honk softly).
- Children are drawn at play among themselves, never as something to interact with, tap or approach.

### Task 7: Events with a time (Wave B; needs Task 10 live)

- A small calendar of city events run by the site, not by users: e.g. a kathputli show at Hawa Mahal at 7 pm, a
  cricket evening on MI Road on Sundays, a diya lighting at Galta Ji at dusk. Data in the repo, IST times.
- "Yaad dilao": a reminder through push if on, and an "Aaj shaam" line on the welcome screen and HUD when one is
  within two hours; at the time, the place gets a marker on the map and a gentle crowd of NPCs so it is never empty.
- Counts only ("12 log aaye"), with the welcome count's thresholds; no attendee list; ghosts never counted.

### Task 4: A small story (Wave B)

- A week-long quest that changes each day, client-side with the server only counting days like the daily goal:
  e.g. a puppeteer's kathputli has gone missing; each day one clue in one district (talk to a character, find a
  thing, watch a show, taste a dish), ending with the show performed with the found puppet and a keepsake to wear.
- Three such stories written and rotated; always finishable by someone who joins mid-week (days are relative to
  their own start); original writing reviewed for respect and accuracy.

### Task 2: Weather you can feel (Wave C)

- From the live weather already fetched: rain (streaks, wet ground sheen, puddles that splash, people under awnings,
  fewer walkers), a summer loo (dust haze, hot-colour grade, fewer people at noon, a matka stand to drink from),
  winter evenings (bonfires to stand by with a warm emote). e2e pins the weather route as today.
- Tier 0: sky and colour only. No gameplay penalty for weather; it is atmosphere.

### Task 6: Leaderboards without names (Wave C)

- Cricket and kite scores: "Aaj ka sabse bada score: 84" per district and for the city, and "tum top 10% mein ho"
  after an innings. Scores only: no names, no ids, no "who", ever, in the API or the page.
- Server: one small write per finished game by a signed-in resident (guests see the board but do not post), sanity
  limits against forged scores (max possible by the rules, rate limit), a daily reset in IST, D1 rows pruned.

### Task 9: Devanagari and a fuller English (Wave C)

- A third language choice: Hindi in Devanagari for every string, card, preview page and goal; fonts subset and
  lazy-loaded so the main bundle and first paint do not grow for Roman-script users; line fit re-measured at
  360 px (Devanagari runs taller: HUD rows, chips, cards).
- English audited for completeness and tone. A native-speaker review of both is the owner's to arrange; the
  implementer flags every line they are unsure of.

### Task 5: Your own corner (Wave D)

- A resident can claim one small spot (a bench plaque, a wall niche, a window) from a fixed list per district and
  decorate it with items earned in wave 2's rewards: a few slots, no free text beyond a filtered short line, no
  images. Others see it with the resident's first name only if the resident chooses to show it.
- Server: one row per resident; claims expire after 30 days away; report and admin removal through Task 10's tools.

### Task 3: Inside places (Wave D)

- One interior per district entered through a door with a fade: a haveli courtyard, a chai shop, Albert Hall's
  gallery (original exhibits inspired by the kind of things shown, no copied artworks), a temple forecourt at
  Galta Ji up to the threshold only, treated with care. Each a small separate scene (lazy chunk), with one thing
  to do inside.
- Presence inside is not shared in this round (you are alone indoors) unless it is cheap to make it a sub-room of
  the district.

### Task 8: Voice at a tapri (last; owner's explicit decision required)

- Opt-in voice for residents seated at the same tapri, at most four, push-to-talk by default, with mute, block and
  report one tap away and a visible "voice is on here" sign before sitting.
- Needs: Task 10 live and exercised; the Workers Paid plan; a TURN/SFU choice with its monthly cost stated before
  any code; a decision on recording (default: none, so reports rest on what the reporter says); age and consent
  wording reviewed. If any of these is missing, this task is not started.
