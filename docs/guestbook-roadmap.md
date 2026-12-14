# FSFM Guestbook / Public Notes Roadmap

Living planning doc for the guestbook concept. Keep this updated as decisions change.

## Legend
- **[Jesse]** = Jesse's idea/request (verbatim intent preserved).
- **[OpenCode]** = OpenCode suggestion/technical note.
- **[Agreed]** = explicitly agreed direction.
- **[Open]** = not decided yet.

---

## 1) Vision

**[Jesse]** Make the website more interactive with the public, but not a full messageboard. A guestbook where people can leave a short message that appears as a floating note.

**[Jesse]** Reuse the existing sticky-note widget vibe. Make a guestbook variant that uses the same collision/physics feel, with notes scattered in a random-ish but put-together way.

**[Jesse]** This should be a noticeable pivot at the bottom of the homepage: fade out the rest of homepage content/widgets, clear a big wide real-estate area (16:9-feeling big window/section, wider than the normal 4:3 content lane), and make the transition from FSFM -> guestbook smooth.

**[Jesse]** In the centre: a `[+] Leave A Message` button. Clicking it opens a window that dims the rest of the website (same feel as Purble Place). The form asks for: name, message (short, max ~2-3 sentences), and a color (reasonable colors only, not too bright/dark). Then submit.

**[Jesse]** No sign-in. No complicated clientside flow.

**[OpenCode]** Aesthetic target: Vista/Fruitiger Aero glass window, soft blur/glow, tactile buttons, sticky-note cards with slight rotation/shadow, calm motion. Avoid “forum/chat app” UI.

## 2) Hard Requirements / Constraints

### Product/UX
- **[Jesse]** No full messageboard.
- **[Jesse]** No sign-in; not complicated on clientside.
- **[Jesse]** Notes look pretty, scattered random-ish but put together.
- **[Jesse]** People can’t be dumb with their notes/stuff (abuse/spam/awful content guardrails).
- **[Jesse]** One message every week? (rate limiting).
- **[Jesse]** Easy for Jesse to see new note details and accept/decline.
- **[Jesse]** New section is a self-contained component/building block like other website features.
- **[Jesse]** Move bubble frequency + reset to sit right under “FIND FSFM”; copyright sits underneath this new guestbook window.
- **[Jesse]** Keep screenshot auto-refresh going.

### Transition / Atmosphere
- **[Jesse]** Noticeable pivot at bottom. Ideally fade/overlay to a fully black background over wallpaper so it doesn’t get confusing.
- **[Jesse]** When scrolled that far down, pause wallpaper-changing mechanic to stop lag and make scrollbar go plain white.
- **[Jesse]** Smooth transition from FSFM -> guestbook.
- **[Jesse]** Maybe a song starts playing once you scroll down that far? Add functionality but don’t use it yet.

### Technical constraints
- **[OpenCode]** Site is static (GitHub Pages, Node build). No first-party server/database.
- **[OpenCode]** Existing embeds use click/hover-to-load facades; avoid unwanted third-party network at idle.
- **[OpenCode]** Must respect reduced-motion and not add heavy idle CPU/GPU.
- **[OpenCode]** Must fit existing CMS/component render system (`src/core/parts.mjs`, `src/render/components.mjs`, `content/site/*.json`, styles, small client JS).

## 3) Recommended Product Shape (lowest risk)

**[OpenCode]** Build as a **curated guestbook wall**, not a realtime chat.

- Public sees: pretty floating approved notes + “Leave a Message” button.
- Submission: goes to moderation queue (not directly public).
- Publish: approved notes appear after moderation (instant only in admin queue; public site updates on publish/sync depending on storage choice).

This gives the vibe Jesse wants without messageboard chaos.

## 4) UX Spec (draft)

### Placement/layout
- **[Jesse]** Bottom homepage pivot section, big/wide (16:9-feel), uses real estate; clear of normal site content.
- **[OpenCode]** Implement as a new homepage section/block `guestbook` rendered as a large Vista window/scene. Inside: heading, short subcopy, centered `[+] Leave a Message`, notes field.
- **[OpenCode]** Move gadget reset/bubble controls block above guestbook (directly under FIND FSFM area) and keep copyright/footer below guestbook.

### Notes field
- **[Jesse]** Floating notes, random-ish but put together, collision like sticky note widget.
- **[OpenCode]** Use deterministic “random” layout from note id/hash (so it doesn’t jump on every reload) with slight rotation/offset. Collision/float can be a lightweight pass (reuse gadget collision ideas carefully; cap count / disable heavy motion under reduced-motion).
- **[OpenCode]** Cap visible notes (e.g. latest 20-40) + “show more” to avoid clutter/perf issues.

### Leave-a-message modal
- **[Jesse]** Purble-Place-style dim/overlay window.
- Fields:
  - Name (short, required, max ~24 chars).
  - Message (required, max ~140-220 chars / 2-3 sentences).
  - Color picker (limited palette of approved note colors; no too-bright/too-dark).
- Submit state: pending / success (“Thanks, your note is awaiting review”) / error.
- **[OpenCode]** Add honeypot field + minimum fill time + basic client validation; real protection must be server-side.

### Scroll transition / atmosphere
- **[Jesse]** Fade to fully black background over wallpaper at guestbook; pause wallpaper cycling there; scrollbar plain white; smooth transition.
- **[OpenCode]** Implementation sketch:
  - A sticky/section observer toggles `body[data-guestbook-zone="true"]`.
  - CSS: fades in a black backdrop layer over wallpaper; simplifies/pauses wallpaper transitions; switches scrollbar colors.
  - JS: call existing wallpaper-cycle stop/start hooks (add start hook if needed); on reset also restore.
  - **Song-on-scroll:** add disabled config hook only (`guestbook.entryMusic` off by default). Never autoplay by default; if ever enabled, require prior user gesture and a visible stop control.

## 5) Content / Data Model (draft)

**[OpenCode]** Add a new content-managed block/section (self-contained).

```json
{
  "type": "guestbook",
  "id": "home-guestbook",
  "title": "GUESTBOOK",
  "content": {
    "eyebrow": "SIGNAL FROM THE FOG",
    "heading": "Leave a note",
    "body": "Leave a little message for FSFM.",
    "buttonLabel": "[+] Leave A Message",
    "maxNameLength": 24,
    "maxMessageLength": 180,
    "colors": ["#f6efcf", "#dff0ff", "#e8d9ff", "#dff6e8", "#f7e1d7"],
    "entryMusic": { "enabled": false, "src": "" },
    "submitEndpoint": "https://.../guestbook"
  }
}
```

**[OpenCode]** Approved note shape:
```json
{ "id": "g_...", "name": "Jesse", "message": "...", "color": "#f6efcf", "createdAt": "2026-12-14T00:00:00Z", "approved": true }
```

## 6) Storage / Moderation Options

### Option A — Static curated notes (no backend, safest)
- **[OpenCode]** Form submits to Formspree/Getform/Google Form (or mailto fallback). Jesse approves manually; approved notes added to `content/site/guestbook.json` (or CMS) and deployed.
- **Pros:** simplest, no server, no public-write DB, fully on-brand UI.
- **Cons:** not instant; manual copy step.
- **Feasibility:** high.

### Option B — Cloudflare Worker + D1 (recommended for real submissions)
- **[OpenCode]** Worker receives POST, validates/rate-limits, stores `approved=0`. Admin view (Cloudflare Access protected) lists pending notes with Accept/Decline buttons. Public GET returns approved notes only.
- **Pros:** easy accept/decline dashboard, account-less submit, no GitHub login needed for visitors.
- **Cons:** small external service to own.
- **Feasibility:** medium-high.
- **Rate limit:** 1 per IP+fingerprint per 7 days (server-side), plus honeypot + Turnstile.

### Option C — GitHub Issues/Discussions backend
- **[OpenCode]** Submissions become issues/discussion entries; approval by label/category. Public site fetches approved entries.
- **Pros:** fits existing GitHub workflow; auditable.
- **Cons:** account-less submit needs token-proxy Worker anyway; UI/moderation less “simple form dashboard”.
- **Feasibility:** medium.

**[OpenCode] Recommendation:** start with **Option A** (ship the wall + form) or go straight to **Option B** if Jesse wants true in-page submit + easy accept/decline panel. Avoid Giscus/forum UIs.

## 7) Anti-abuse / Safety

**[Jesse]** Make sure people can’t be dumb with notes. Rate limit (maybe 1/week).

**[OpenCode]** Required controls:
- Server-side validation: length limits, allowed charset, strip HTML, reject URLs if desired, profanity/blocklist (lightweight), max name length.
- Color allowlist (preset palette) — never trust free color input.
- Honeypot + minimum submit time + Turnstile/captcha (for Worker option).
- Rate limit: 1 message/week per IP hash (and soft per-browser cooldown).
- Moderation queue default `approved=false`; nothing public without approval.
- Easy decline/delete; ban repeat offenders by IP hash.
- No file uploads. No links rendered as clickable (or heavily sanitized).

## 8) Performance / Accessibility

- **[OpenCode]** Pause wallpaper cycling and heavy effects when guestbook zone active (and respect reduced-motion).
- **[OpenCode]** Keep notes count bounded; use simple CSS transforms, not continuous expensive physics when idle.
- **[OpenCode]** Modal is keyboard accessible (focus trap, Escape closes, labelled inputs).
- **[OpenCode]** Form works without complex client app; clear errors; success state announces politely.
- **[OpenCode]** No third-party fetch until submit/open-modal action (or use plain link).

## 9) Implementation Phases

### Phase 0 — Design/decisions (this doc)
- **[Open]** Choose storage/moderation option (A/B/C).
- **[Open]** Confirm section copy, palette, max lengths, rate-limit window.

### Phase 1 — Static UI/component (no live submissions)
- Add `guestbook` section schema + renderer + styles + client JS.
- Render approved notes from local content (`content/site/guestbook.json`).
- Add modal UI + validation (submit can be disabled or mailto/form link placeholder).
- Add scroll transition (black fade, pause wallpaper cycle, white scrollbar).
- Move bubble/reset under FIND FSFM; footer below guestbook.

### Phase 2 — Submission + moderation
- Implement chosen backend (A or B).
- Add accept/decline flow.
- Wire public list to approved entries.

### Phase 3 — Polish
- Collision/scatter tuning, mobile layout, empty/loading states.
- Optional (off by default): entry-music hook.

## 10) Open Questions

- **[Open]** Which storage option does Jesse want: manual curated (A) or Worker+D1 with accept/decline panel (B)?
- **[Open]** Should visitors see “pending review” after submit? (recommended yes)
- **[Open]** Should notes be clickable/expandable or text-only cards?
- **[Open]** Max note count shown at once / pagination?
- **[Open]** Exact guestbook title/copy.
- **[Open]** Entry music: keep as disabled hook only for now? (**[OpenCode]** recommends disabled by default.)

## 11) Notes

- **[Jesse]** “THIS GUESTBOOK THING sounds like SO COOL dude”.
- **[OpenCode]** This fits the site best as a curated “Aero sticky-note wall” — personal and playful, not a forum.

---

## Appendix — append-only log

**Rule (Jesse, 2026-12-14 19:32 UTC):** this roadmap is **append-only**. Never remove or overwrite earlier lines; add corrections/decisions as new timestamped entries below. OpenCode must always refer back to this file before doing guestbook work.

### 2026-12-14 19:32 UTC — final pre-build direction

- **[Agreed]** Guestbook is greenlit conceptually. Homepage must be perfect first; this deploy round is the last deploy before going local for guestbook work.
- **[Jesse]** “lets do this thing!!” / “holy shit lets get this going”.
- **[Jesse]** Asked what real-life work is needed from Jesse. **OpenCode answer:** the only hard dependency is choosing/providing an external submission+moderation home (recommended: Cloudflare account + Worker/D1 + Cloudflare Access for an accept/decline admin view). Jesse must also provide/approve final copy, palette, max lengths, rate-limit window, and the moderation inbox email/domain. No coding work is blocked on Jesse for Phase 1 (static UI/component, local sample notes) beyond decisions recorded in this doc.
- **[OpenCode]** Next local phase: build the self-contained guestbook component (schema/render/styles/client JS) with local sample approved notes and a disabled/placeholder submit path; do not wire external backend until the Phase 0 choices are locked.
