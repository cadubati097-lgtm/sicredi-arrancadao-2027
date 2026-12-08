<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Simulator structure
- Start-sequence rules live in `src/lib/tree.ts` as pure functions taking timestamps; UI and audio only read them. Why: timing rules stay testable without a browser.
- Images are CDN pointers (`src/assets/*.asset.json`, read `.url`). Why: keeps large media out of the repo.
- 3D scene colors come from the `--scene-*` tokens in `src/styles.css`, resolved to rgb at runtime in `TreeScene.tsx`. Why: three.js cannot parse oklch.
- Touch play enters fullscreen from the name form's submit tap (`PilotGate`), before any await, never on load. Why: browsers refuse fullscreen and orientation lock without a user gesture.
- Anything usable while playing on a phone lives inside the `.training-layout` section. Why: it is the fullscreen element, so nodes outside it are invisible in fullscreen.
- Passes are written only through the `register_pass` database function, which enforces the per-name attempt limit; the browser never inserts into `passes`. Why: a client-side limit can be bypassed.
- Ranking rules shared with the UI (attempt limit, name check, ms rounding) live in `src/lib/ranking.ts` and mirror the SQL. Why: one place to change, covered by tests.
- Index re-renders per frame only while a run is prestaged or in countdown, and `TreeScene` draws on demand from a memoized `lights` prop. Why: weak phones stutter on a constant 60 fps React + three.js loop.
- Finger input on the two-step button uses native non-passive touch listeners; a `touchcancel` aborts the run without saving a pass. Why: system gestures (screenshot, long-press menu) must not burn an attempt.
- The tree body and sign are drawn on a canvas (`useArtwork` in `TreeScene.tsx`) and used as textures, not image files. Why: lettering and edges stay sharp on any screen, even without antialiasing.
- The ranking reset UI is the self-contained `ResetRanking` component passed as `Ranking`'s `boardAction`. Why: it must render inside the fullscreen board, where dialogs are invisible.
- The presenters area (`/admin`, `/apresentadores`) opens with the secret code in the link (`?chave=`), never with sign-in; only its SHA-256 is stored, in `public.admin_links`, and the plain code never goes into the repo. Why: the owner wants anyone holding the link to get in, and a bare `/admin` would be guessable.
- Resetting the ranking archives passes (`passes.archived_at`) through the `reset_ranking_with_key` database function, which checks the code itself; ranking, attempts and times ignore archived rows. Why: every pass stays saved, and the check cannot be skipped from the browser.
- Presenters' practice is `/?livre=true&chave=…`: `Index` grants it only when `checkAdminKey` (`src/lib/admin-key.ts`) accepts the code, otherwise redirects to `/apresentadores`; in it nothing calls `register_pass`. Why: admins play without a name and must never touch the ranking.
