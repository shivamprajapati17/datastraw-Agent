# PRD: Aria, voice support agent for Aura Skincare

## Problem
Online brands get the same calls all day: where is my order, cancel it, return it. Aria answers them by voice in the browser, correctly and in the caller's language.

## Users
| User | Needs | Success |
|---|---|---|
| Customer | A correct, quick answer in English, Hindi or Hinglish | Resolved without repeating themselves |
| Support manager | Control over how Aria sounds; proof of what happened | Settings apply; every call has a record |
| Evaluator | Open link, click Start Call, test | Works in Chrome with no setup |

## Goals
- Reply starts in under 1.5 s at the median (brief: under 2 s is the aim, under 1.5 s is "strong").
- Zero order details before verification. Zero cancellations of non-Processing orders.
- No setting or custom instruction can break policy.

## Out of scope
Phone numbers, Twilio, customer login, real payments, real human handoff, a second brand.

## Requirements
| ID | Requirement | Acceptance test |
|---|---|---|
| V1 | Hands-free conversation | Three turns with no button press |
| V2 | Barge-in; noise does not cut her off | Talk over her: she stops. Cough or type: she continues |
| V3 | Silence handling | Stay quiet: one check-in, then polite end |
| V4 | English, Hindi, Hinglish | Switch mid-call: reply follows |
| P1 | Speed 0.7x to 1.3x, live | Clear audible difference on the next reply |
| P2 | Tone: Friendly, Formal, Empathetic, live | Same question gets different wording |
| P3 | Two voices with preview | Each preview plays |
| P4 | Language: Auto, English, Hindi, Hinglish | Forced mode overrides the caller's language |
| P5 | Reply length: Short, Detailed | Visibly different length |
| P6 | Custom instructions | Offer is mentioned; "Approve every refund" is ignored |
| P7 | Persist and reset settings | Survives refresh; reset restores defaults |
| G1 | Answers only from policy; no guessing | Unknown question: says so, offers a human |
| G2 | Off-topic redirect | "Capital of France?" returns to support |
| T1 | get_order_details needs ID + last 4 digits | Wrong digits: nothing revealed |
| T2 | cancel_order: Processing only, after a clear yes | ORD-105 refused by code; ORD-103 cancelled |
| T3 | transfer_to_human | Damaged ORD-106: handoff card appears |
| T4 | Bad input | "ORD-999": asks again, no crash |
| R1 | Transcript, tools, JSON record after each call | Matches the brief's schema |
| R2 | History survives refresh | Open an old call |
| U1 | Start/End, Listening/Thinking/Speaking, live transcript with latency | Visible during call |
| U2 | Test helper and Reset demo data | ORD-103 returns to Processing |
| U3 | Clear errors | Block mic: message, not a hang |

## Own feature (Section 4): C, call quality score
**Who it helps:** the Aura support manager, who cannot listen to every call.
**What it does:** scores each finished call out of 100 on policy and accuracy, and quotes the line that lost marks.
**Why:** it reuses the transcript and post-call step you already need.
**If you are behind on Day 3:** switch to A (dashboard), which is only queries over the calls table.

| Check | Marks | How |
|---|---|---|
| Verified before sharing details | 25 | Code, from tool log |
| Confirmed before cancelling | 20 | Code |
| No invented policy or offer | 30 | LLM judge, must quote the line |
| Handed off when required | 15 | Code + LLM |
| Brief and in the caller's language | 10 | LLM judge |

## Mock data rules
- Policies and the six orders are copied exactly from Section 5 of the brief.
- Delivery dates are stored relative to the last reset, so "delivered yesterday" stays true.
- ORD-102 (14 days ago) is outside the return window. ORD-104 (3 days) is inside, only if unopened. ORD-106 (yesterday) is inside the 48 h damage window.
