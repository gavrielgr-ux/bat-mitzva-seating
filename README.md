# סידורי הושבה

A seating planner with a hall map, a guest sheet and RSVPs, synced live between devices.
Hebrew, RTL, static, no build step.

**This repository holds no guest data.**
Names, event details and answers exist only in the database, behind unguessable links.
Keep it that way: do not commit backups, guest lists, plan links or the portrait.
The portrait on the invitation is its own database record (`art-<id>`), named by the event's `art` field.
Replace it in the app, under the event details.

| Path | Purpose |
| --- | --- |
| `index.html`, `style.css`, `app.js` | The organiser's app: hall map and guest sheet |
| `rsvp.html` | The page a family opens from its personal link |
| `model.js` | Pure data model: validation, patches, backup import, CSV |
| `firebase.js` | Database connection |
| `netlify/functions/calendar.mjs` | Serves the event as a calendar file. Runs on Netlify only |
| `test/` | `npm test` |

## How it works

- `index.html#plan=<id>` opens a plan. **Whoever has this link can see and edit everything.**
  The browser remembers it, so the bare address works on that device afterwards.
- `rsvp.html#rsvp-<token>` shows one family its own invitation and nothing else.
- The map and the sheet render from one state, so a change in either appears in the other.
- An edit writes only the fields it changed, so people can work at the same time.
  Undo reverts those fields only, and never someone else's work.
- Zoomed in far enough to read, every taken chair shows its guest. Drag a name to
  another chair to move or swap it (press and hold on a phone). Until then, places follow the guest list.
- After an answer, a table counts the people who are coming.
  A family that has not answered counts in full, and one that declined frees its seats.

## Storage

It uses the same Firebase Realtime Database as the `shopping-list` project.
Its rules let a signed-in (anonymous) client read or write a child of `shared-lists` if it knows
the child's id, and refuse to list the ids. Each plan and each RSVP is one such child.
They are not added to that project's `!index`, so they stay undiscoverable.

## Hosting

Both of these publish `main`:

- **Netlify**, `batmitzva.netlify.app`: the address guests get. It is set in `GUEST_PAGE` in `app.js`
  and in `og:image` in `rsvp.html`; change both if the site is renamed.
- **GitHub Pages**: the original address. Keep it on, since invitations already sent may point to it.
