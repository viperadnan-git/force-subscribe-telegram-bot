# AGENTS.md

**TLDR:** a Telegram bot on Telegram Serverless with a Svelte Mini App. People
must join the chats an admin names before they can post or get in. The bot's
code is in `tgcloud/`, the app's in `src/`. Use `bun`, run `bun run check`
before calling a change done, and let whatever asks Telegram run as a job.

Keep this file short and true: fix or delete a rule nobody follows.

## Where to look things up

- **The SDK and the platform's rules:** the reference bundled with the
  installed CLI, among its docs templates in
  `node_modules/@tgcloud/cli/`. It matches the installed version.
- **The platform and the Bot API:** Telegram's own pages. Look a method up
  before using it; don't trust memory.
- **Limits the platform docs leave out:**
  [docs/platform-limits.md](docs/platform-limits.md).
- **A command:** `bunx tgcloud --help`. Telegram's docs write `npx`; use
  `bunx`.

## Layout

| Folder      | What it holds                                                                |
| ----------- | ---------------------------------------------------------------------------- |
| `tgcloud/`  | All the platform runs: tables, handlers, endpoints, tasks and shared modules |
| `src/`      | The Mini App, built to `dist/`                                               |
| `server/`   | Runs the same bot as a webhook server. Temporary: nothing else may need it   |
| `tests/`    | Offline tests, on the webhook server's stand-in for the SDK                  |
| `.local/`   | Notes and scratch. Never commit it                                           |
| `.tgcloud/` | The CLI's state and credentials. **Never read or edit it**                   |

## How the bot works

- **Handlers and endpoints never wait for Telegram.** They live for seconds and
  any Bot API call can stall. They read the database and kv, then queue a job.
  Two exceptions, each commented: `/claim`, whose token must not be stored, and
  the bot's own name, asked for once a day.
- **A job may run twice**, because its run can be killed at any point. Make the
  second run end like the first. A long job works in steps: it returns
  `{ next, delay }` and goes on from there.
- **A new kind of job** needs a line in the task that runs them.
- **From the app**, slow work is an "op": one endpoint queues it, another says
  how it went. Every op about a chat asks Telegram again whether the person is
  an admin there. Keep it that way.
- **When a check fails, people may post.** Only a clear "not in that chat"
  counts against someone.
- **A mute is recorded before it is made**, and only recorded mutes are lifted.
  When an admin changes someone's rights, the bot forgets its mute.
- **A save sends the version it was made from**, and a stale one is refused.
- **Texts people see:** plain words, sentence case, the bot says "I". An error
  says what is wrong and what to do.

## Database

- SQL is written by hand, so it runs the same in both modes. Booleans come back
  as `0` and `1`.
- There are no foreign keys. Delete what hangs off a row in code.
- Only the users table may keep growing. A test fails when a query scans a
  table that grows, so add an index or start from a key.
- Deploying never touches the database; `bunx tgcloud migrate` does. Deleting a
  declaration drops nothing: mark it `.deprecated('reason')`.

## Mini App

- **The UI kit is chathop's, not ours.** Read its
  [README here](src/lib/ui/README.md) first. The rules:
    - Never edit a file in `src/lib/ui/`. It is a copy of chathop's.
    - **A change goes to chathop first**, then is copied here. Until then, build
      it as this app's own component, outside that folder and without the `ui-`
      or `--ui-` prefix.
    - Copy only the components this app uses, with what they import.
- Use a kit component wherever one fits. Our own take their sizes and colours
  from the `--ui-*` tokens and never use the `ui-` or `--ui-` prefix.
- **Admins get our own palette**, light or dark as their Telegram is:
  `src/palette.css`, the only file of ours that sets `--ui-*` tokens. Check a
  colour in both. The join page is for everyone else, so it keeps the person's
  own theme. `index.html` picks.
- Show what is known at once, then look it up again. An answer from before a
  change must not undo it on the screen. Placeholders are as big as what
  replaces them, and nothing spins.
- Biome enforces the kit's rules. When it refuses something, rename or move it
  in the app; don't loosen the rule.

## Commands

```sh
bun install
bun run check           # lint, types and tests: run it before you are done
bun run dev             # the app in a browser; calls to the bot fail there
bun run deploy          # build, push, migrate, set the bot up
bunx tgcloud status     # what differs from the cloud
bunx tgcloud webhook    # whether updates reach the platform
bun run server          # the webhook server; settings in .env
```

- `deploy` goes to whichever bot `bunx tgcloud login` linked. Link a test bot.
- `bunx tgcloud run` uses the **real** database and Bot API, and what it queues
  really runs.
- The webhook server takes the bot's updates over. Run
  `bunx tgcloud webhook sync` to give them back to Serverless.

## Docs and comments

- Start with a TLDR. Write short, plain sentences.
- Don't write down what can be looked up live: app addresses, bot links, links
  deep into someone else's docs. Name the thing and how to find it.
- Say what a folder is for. Name a file only when the reader must open it.
- Limits, versions and counts go stale. Measured ones live in one place, with
  their date.
- Comment only a reason the code cannot show, in one line where possible.
