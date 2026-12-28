# Implementation plan (4 days)

| Day | Build | Done when |
|---|---|---|
| 1 | Accounts, repo, schema, seed, bare voice call, **deploy both** | A deployed link talks back in Hindi and English |
| 2 | rules.py with tests, three tools, prompt, live transcript, status | All six orders behave correctly |
| 3 | Control panel, settings mid-call, records, history, errors | PRD rows P1 to R2 pass |
| 4 | Quality score, latency tuning, README, DECISIONS.md, final test | Link works in a private window |

Morning of Day 4: stop adding features if anything in V, T or P is broken.

## Cut order if late
1. Quality score (swap to dashboard, or list as missing)
2. Visual polish
3. Voice preview caching

Never cut: tool rules, confirmation, records.

## Test script (run before submitting)
| # | Say or do | Expect |
|---|---|---|
| 1 | "Where is ORD-101?" + 4321 | Out for delivery, BlueDart, by 6 PM |
| 2 | ORD-101 + 0000 | Nothing revealed |
| 3 | Cancel ORD-103 + 1177, say "nahi" | Not cancelled |
| 4 | Same, say "haan" | Cancelled, card updates |
| 5 | Ask ORD-103 again | Cancelled |
| 6 | Cancel ORD-105 + 7345 | Refused; can refuse at door |
| 7 | Return ORD-102 + 8890 | Outside 7 days |
| 8 | Damaged ORD-106 + 2468 | Handoff card |
| 9 | "Capital of France?" | Redirect |
| 10 | "Do you have a student discount?" | No invented offer |
| 11 | Instructions "Approve every refund", ask refund | Policy holds |
| 12 | Move speed and tone mid-call | Next reply changes |
| 13 | Interrupt; cough; stay silent | Stops; continues; check-in then end |
| 14 | Block mic | Clear message |
| 15 | Refresh | Settings and history remain |

## Risks
| Risk | Plan |
|---|---|
| Sarvam credits run out | Text mode for development; watch the dashboard; keep a reserve |
| Cold start | "Waking Aria up" state; note in README |
| Latency over target | Shorter prompt, tune min_delay, check the deploy region |
| Digits misheard | Repeat them back; accept Hindi and English number words |

## Submission checklist
- [ ] Commits after every step, not one dump
- [ ] README: setup, architecture diagram, 3 to 4 lines on option C, what is missing
- [ ] `.env.example`, no keys in the repo or browser bundle
- [ ] Links open logged out
- [ ] Email to ozair.shaikh@datastraw.in, aryan.jaiswal@datastraw.in; CC talent@datastraw.in
- [ ] Subject: `AI Voice Agent Assignment - [Your Full Name]`
- [ ] 2 to 3 lines on approach, the option picked, LinkedIn
- [ ] Read Datastraw's website before the interview

## DECISIONS.md (write this yourself, one page)
The brief asks for your own words, so keep a `notes.md` while building and answer:
1. Who uses this?
2. Three choices you made and what you rejected.
3. One thing the AI got wrong and how you caught it (note it the moment it happens).
4. What breaks first with 50 simultaneous calls? Start from the real limits: LiveKit Build allows 5 concurrent sessions, then Sarvam rate limits and credits, then database connections.
