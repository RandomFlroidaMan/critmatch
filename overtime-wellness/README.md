# The Overtime Collective — Overtime Mens Health Community

A self-contained wellness community platform: progress wall with auto-awarded
badges, peptide/experience discussion board, staff & founder profiles, a
mitochondria score leaderboard, and several growth features aimed at driving
traffic and sales back to Overtime Mens Health.

Real backend (Node.js/Express + SQLite), not a static mockup — accounts,
uploads, badges, and the leaderboard all persist for real.

Visual identity matches Overtime's concierge-telemedicine positioning: black,
gold, and a luxury cream white, with a soft gold "backlighting" glow behind
the nav, headings, cards, and buttons throughout (`public/css/style.css`
`:root` variables + the `body::before` ambient glow layer). Swap the
`--accent`/`--gold`/`--cream` values there to adjust the palette.

## Quick start

```bash
cd overtime-wellness
npm install
cp .env.example .env        # then edit .env (see "Configuration" below)
node seed.js                # creates demo staff/founders/patients/data
npm start                   # or: node server/index.js
```

Visit `http://localhost:3000/welcome.html` for the public, no-login landing
page, or `http://localhost:3000/index.html` for the full logged-in app.

## Running on Replit

1. Create a Repl (Node.js), then upload/unzip this project's contents into it
   (or drag the `overtime-wellness` folder in). A `.replit` file is already
   included so the Run button uses `npm start`.
2. Open the **Shell** tab and run `npm install`.
3. Open **Secrets** (the padlock icon) and add `JWT_SECRET` (any long random
   string), plus optionally `SHOPIFY_STORE_URL`, `YOUTUBE_API_KEY`,
   `PUBLIC_BASE_URL` — see `.env.example` for what each does. Secrets show up
   as environment variables automatically; you don't need a `.env` file on
   Replit.
4. In the Shell, run `node seed.js` once to create the demo accounts/data.
5. Click **Run**. Replit opens a webview with your public URL — that's the
   same app, reachable at `<your-repl-url>/welcome.html` (public landing) and
   `<your-repl-url>/index.html` (full app).

**Persistence note:** progress photos and the SQLite database
(`data/overtime.sqlite`) are stored on local disk. On a normal always-on
Repl this persists fine between restarts. If you later use Replit
**Deployments**, use a **Reserved VM** deployment (not Autoscale) — Autoscale
runs multiple ephemeral instances that don't share a disk, which would break
both the database and image uploads. For real scale, move the database to
Postgres and photo storage to S3/Cloudinary as noted below.

Demo logins created by `seed.js` (change/remove before going live):

| Role         | Email                                  | Password           |
|--------------|------------------------------------------|---------------------|
| Clinic Owner | owner@overtimemenshealth.com             | ClinicOwner12345!   |
| Super Admin  | superadmin@thedosehub.com                | SuperAdmin12345!    |
| Admin        | admin@overtimemenshealth.com             | Admin12345!         |
| Founder      | founder1@overtimemenshealth.com          | Founder12345!       |
| Staff        | staff.taylor@overtimemenshealth.com      | Staff12345!         |
| Patient      | patient1@example.com … patient5@example.com | Patient12345!    |

One progress photo and one community post are seeded as **pending** so you
can see the Moderation Queue in action immediately after logging in as an
admin/owner.

## Roles and permissions

| Role           | Access |
|----------------|--------|
| `patient`      | Post progress photos, community posts, comments, mito scores. Everything they submit starts as **pending** until reviewed. |
| `staff`        | Everything a patient can do, plus their own staff profile (wellness journey, specialties, scheduling link) and the Shopify keyword mapping / About Overtime text. |
| `founder`      | Same as staff, plus their own founder profile (bio, socials, YouTube videos). |
| `admin`        | Everything above, plus the **Moderation Queue** (approve/reject any progress photo or community post before it goes public). Designated by a clinic owner or super admin — never self-serve. |
| `clinic_owner` | Full access to everything, including the **Manage Team** panel to promote/demote users between patient/staff/founder/admin. There is normally one (or a small number) of these per clinic. |
| `super_admin`  | Same full access as clinic_owner. Represents someone **outside** the clinic with ties to The Dose / Health Math Hub platform itself (e.g. platform support/ops), not an Overtime Mens Health employee. |

`clinic_owner` and `super_admin` are intentionally **not grantable through the
app UI or API** — see [`scripts/set-role.js`](#bootstrapping-the-first-clinic-owner--super-admin)
below. A clinic owner can hand out the `admin` role to anyone at
Admin → Manage Team; admins cannot promote anyone (including themselves).

### Content moderation

Every progress photo and every community post is created with `status =
'pending'` and is invisible to everyone except its author and moderators
until an `admin` / `clinic_owner` / `super_admin` approves it from the
**Moderation Queue** tab. This is the deliberate human checkpoint against
nudity or other inappropriate content reaching the public Progress Wall or
Community board — nothing is auto-approved. Progress photo badge numbers
("First Progress Photo", etc.) are assigned at approval time, not upload
time, so a rejected photo never creates a gap in someone's numbering.
Patients can see the review status (pending/approved/rejected) of their own
submissions on their Profile page. Comments are not currently moderated —
see "Ideas not built yet" below if you want to extend this to comments too.

### Bootstrapping the first clinic owner / super admin

```bash
# Have the person register a normal account in the app first, then:
node scripts/set-role.js owner@overtimemenshealth.com clinic_owner
node scripts/set-role.js someone@thedosehub.com super_admin
```

This only works run directly against the server/database (not over HTTP), by
design — granting full access to everything shouldn't be a button anyone
can click from inside the app.

## What's built

- **Progress Wall** — patients upload a photo; every single post earns a
  numbered badge ("First Progress Photo", "Second...", etc.), plus bonus
  milestone badges at 5/10/25/50/100. Clicking any photo opens that patient's
  full timeline, so a 4th photo links back to their 1st, 2nd, and 3rd.
- **Community Discussion** — experience / peptide-stack / encouragement
  categories, comments, and a fixed "not medical advice, shared of their own
  free will" disclaimer rendered under every single post (also enforced in
  the HTML, not just copy someone could delete).
- **Meet the Staff** — each staff member's own wellness journey, specialties,
  hobbies, why they chose Overtime, what they focus on in their own health,
  and a scheduling link (Calendly or similar) so a visitor can book directly.
- **Founders** — bios, social links, and each founder's latest YouTube videos.
  If a `YOUTUBE_API_KEY` + channel ID are configured, videos pull live from
  YouTube; otherwise it falls back to manually-added video links so the
  section still works with zero API setup. Includes an "About Overtime Mens
  Health" blurb and a "Shop Overtime" button.
- **Mitochondria Leaderboard** — patients/staff/founders submit a score with
  a mandatory checkbox using the exact consent wording you specified. The
  server rejects the submission if consent isn't checked — it's not just a
  UI formality. Public leaderboard ranks everyone who has consented.
- **Growth features** (see below) — referral program, Shopify product
  tie-ins on stack posts, a public marketing landing page, and email capture.

## Growth / traffic features included

These were built in, on top of the explicit feature list, specifically to
turn the community into an acquisition and retention channel for Overtime:

1. **Referral program** — every user gets a unique referral code/link
   (Profile → Referral Program). Signups via `?ref=CODE` are tracked, and
   inviting people earns its own badge tier, reusing the same badge system.
2. **"Shop this stack" product tie-ins** — when a patient posts in the
   Peptide Stack category and mentions a compound you've mapped (e.g.
   `bpc-157`, `sermorelin`), the post automatically shows a "Shop BPC-157 →"
   button linking straight to that Shopify product. Admin/staff/founders
   manage the keyword → product mapping from the in-app Admin page — no code
   changes needed as your catalog changes.
3. **Public "welcome" landing page** (`welcome.html`) — a no-login page built
   to be the actual front door: a teaser of the progress wall, the About
   Overtime blurb + Shop button, founders' latest videos, a leaderboard
   preview, and an email capture form. This is the page to link from ads,
   Shopify, or social — it sells the community and the clinic before asking
   anyone to sign up.
4. **Email capture / newsletter signups** — stored server-side
   (`newsletter_signups` table) for you to export into whatever ESP
   (Klaviyo, Mailchimp, etc.) you use for remarketing.

### Ideas not built yet, worth considering next

- **Automated milestone emails/SMS** ("You just posted your 10th progress
  photo — here's 10% off your next stack order") once you wire up an email
  provider.
- **Loyalty/points tiers** redeemable for Shopify discount codes, on top of
  the existing badge system.
- **"Ask the Founders" Q&A** submission box that feeds their next video.
- **Monthly community challenges** with a prize funded by a Shopify gift
  card, using the existing leaderboard/badge plumbing.
- **SEO-indexable public profile pages** (a public, read-only version of a
  patient's timeline, with their permission) to pull in organic search
  traffic from people searching specific compounds/protocols.

## Configuration (`.env`)

See `.env.example` for the full list. The two worth calling out:

- `YOUTUBE_API_KEY` — enables live "latest videos" pulls per founder. Without
  it, add video links manually via `POST /api/founders/:id/videos`.
- `SHOPIFY_STORE_URL` — the destination for every generic "Shop Overtime"
  button. Individual product links (for the stack tie-ins) are managed
  in-app under Admin, not in `.env`.

## Architecture notes

- **Database**: SQLite via `better-sqlite3` — no external database service to
  provision, and it works on any reasonably recent Node (no bleeding-edge
  version requirement, unlike Node's newer built-in `node:sqlite`). The file
  lives at `data/overtime.sqlite` and is git-ignored. For a larger production
  deployment, swap `server/db.js` for Postgres/MySQL; the rest of the app
  only talks to it through plain SQL in the route files.
- **Auth**: email/password with `scrypt` hashing (Node's built-in `crypto`,
  no native dependency) and a JWT stored in an httpOnly cookie.
- **Uploads**: progress photos are stored on local disk under
  `uploads/progress/` and served statically. For production, point this at
  S3/Cloudinary/etc. instead of local disk (multer's `diskStorage` in
  `server/routes/progress.js` is the only place that would need to change).
- **Frontend**: plain HTML/CSS/vanilla JS (`public/`), talking to the API
  with `fetch`. No build step — you can copy the `public/` folder's markup
  directly into another site's templates if you'd rather host the frontend
  separately from this backend (just update the API base URL in
  `public/js/api.js`).

## Before this touches real patient data

This is a working real backend, not a mockup, but a few things are
intentionally left for you (or whoever hosts it) to decide before it goes
live with real patients:

- Put it behind HTTPS and set `NODE_ENV=production` (this makes the session
  cookie `secure`, so it's only sent over HTTPS).
- Add rate limiting on `/api/auth/login` and `/api/auth/register` (e.g.
  `express-rate-limit`) to slow down credential stuffing.
- Move uploaded photos off local disk to S3/Cloudinary/etc. before scaling
  past a single server, and put a CDN in front of them.
- Decide a data-retention/deletion policy for mitochondria results and
  progress photos, since patients are consenting to public posting of real
  health data — you'll likely want a "remove my result" or "delete my
  account" path even though it isn't in the current spec.
- Consider a lightweight moderation step (staff review, or a report button)
  on community posts before they go fully public, given the peptide-stack
  discussion touches supplement/medication use.

## Copying this into an existing site

Everything needed to run standalone is in this one `overtime-wellness/`
folder. If you're pasting pieces into a site you've already built:

- The **backend** (`server/`, `seed.js`, `package.json`) needs to run
  somewhere as a Node process (a VPS, Render, Railway, Fly.io, etc.) — it
  can't be pasted into a static site.
- The **frontend** (`public/*.html`, `public/css`, `public/js`) can be copied
  as-is into another site's hosting as long as it can still reach the API —
  either by hosting the backend on a subdomain (e.g.
  `api.overtimemenshealth.com`) and updating the fetch URLs in
  `public/js/api.js` and `public/welcome.html`, or by reverse-proxying
  `/api` and `/uploads` to this Node process from your existing site's server.
