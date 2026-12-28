# UI and UX flow

## Screens
| Route | Contents |
|---|---|
| `/` | Call console (main screen) |
| `/history` | List of past calls |
| `/history/[id]` | Transcript, tools, JSON record, quality score |

## Console layout (desktop)
```
+---------------------------------------------------------------+
| Aura Skincare · Aria                  [Call] [History]        |
+-----------------+----------------------------+----------------+
| VOICE CONTROLS  |  Status: ● Listening       | TEST HELPER    |
| Speed  ──o──    |  [ Start Call ]            | ORD-101  4321  |
| Tone   [ v ]    |                            | ...            |
| Voice  (•) ▶    |  Live transcript           | [Reset data]   |
| Language [ v ]  |  10:02 You: ...            |----------------|
| Length  S | D   |  10:02 Aria: ...  · 1.1 s  | ORDER / HANDOFF|
| Instructions    |                            | card           |
| [Reset default] |                            |                |
+-----------------+----------------------------+----------------+
```
Mobile: single column (call, then Controls and Test helper as collapsible sections).

## Call states
```mermaid
stateDiagram-v2
  [*] --> Idle
  Idle --> Connecting: Start Call
  Connecting --> Error: mic blocked / timeout
  Connecting --> Listening: agent joined, greets
  Listening --> Thinking: caller finished
  Thinking --> Speaking
  Speaking --> Listening: done or interrupted
  Listening --> Ended: End Call / silence
  Ended --> Summary: record saved
  Summary --> Idle
  Error --> Idle: Retry
```

## Customer flows
**Order status:** ask order ID, ask last 4 digits, verify, answer with status and courier.

**Cancel:** verify, check status. Processing: repeat order ID and item, wait for yes, cancel, card flips to Cancelled. Shipped or Out for Delivery: explain, mention refusing at the door.

**Return:** verify, check delivery date. Inside 7 days: only if unopened and unused. Outside or opened: polite refusal.

**Damaged:** verify, check 48 h, ask them to keep photos, transfer, handoff card.

**Unknown or off-topic:** say she does not have that information and offer a human, or steer back to support.

## Manager flow
Change a control, it saves to the browser, toast says "Applies from next reply". Preview plays the voice. After a call, open the record and score.

## Sample lines
- Greeting: "Hi, this is Aria from Aura Skincare. How can I help?"
- Confirm: "Just to confirm, cancel ORD-103, the Green Tea Face Wash and Toner?"
- Check-in: "Are you still there?"
- Handoff: "I'm connecting you to a teammate. I've shared the details, so you won't need to repeat them."

## Design notes
- Status uses colour **and** text. Buttons and slider work by keyboard.
- Show latency in small muted text on each Aria reply.
- The handoff card shows customer, order, reason, summary.
- JSON record has a Copy button.
- Every list has an empty state ("No calls yet. Start one from the console").
