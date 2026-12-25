# Platform limits, measured

**TLDR:** handlers and endpoints get about 3 seconds, tasks 30, and all of them
about 1 second of CPU. Any Bot API call may never be answered.

These are observations, not promises. Measure again before leaning on one, and
change its date.

## Measured for chathop, 23 Dec 2026, CLI 0.3

| What                                       | Measured                               |
| ------------------------------------------ | -------------------------------------- |
| Handler, and anything under `tgcloud run`  | 3 s, of which about 1 s CPU            |
| Task                                       | 30 s, of which about 1 s CPU           |
| Saving and waking a job                    | about 28 ms, and it starts 60 ms later |
| Endpoint, there and back from Telegram Web | about 223 ms                           |
| Database read, write                       | 2–4 ms, 15–18 ms                       |
| kv or cache call                           | 1–2 ms                                 |
| Messages to a busy group never answered    | about 1 in 60                          |

Measured again for this project on 25 Dec 2026, with the same result: the 3 s and
1 s limits under `tgcloud run`, database reads, and kv calls. Also seen that day:

- A scheduled run can start most of a minute late. `tgcloud tasks` says "still
  running" while it waits.
- Telegram Web accepts a request for its chat list, shows nothing and never
  answers. So the app keeps Link / ID usable meanwhile.

From chathop's measuring as well:

- A killed handler is not delivered again, and a killed run skips `finally`.
- `Date.now()` stands still while code computes.
- Waiting costs no CPU, so a task is for waiting and not for computing.

## What this project does about it

- Jobs are claimed for a little longer than a task lives, so one whose run was
  killed comes back by itself. A killed run is not counted as a failed try.
- Calls that don't need each other are made together.
- The app opens with one call, and shows the last known state meanwhile.
