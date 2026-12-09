# Episode 02: Two Patients, One Slot (working title)

Draft for Somila. Written without sight of E01's cut, so anything about E01 is marked **[check]**.
Proof shown on camera is real: the production database and the `npm run test:booking-race` test.

## Logline
Two patients message the practice at the same second and ask for the same 09:00 slot. Before the fix, both get "confirmed". After it, one gets the slot and the other is offered the next one. Same system, same second, one lock.

## Runtime and shape
About 5 to 6 minutes. Cold open, problem, fix, proof, close. **[check]** match E01's length and pacing.

## Beat sheet

| # | Beat | On screen | Voiceover (draft) |
|---|---|---|---|
| 1 | Cold open | Two phones, two WhatsApp chats. Both type "Book me Tuesday 09:00" and hit send together. | "Two patients. One slot. Same second." |
| 2 | E01 callback | E01's cliffhanger clip **[check]**. | "Last time, the receptionist confirmed a booking. This time, it confirmed two." |
| 3 | The old way | Diagram: check the calendar, then write. A gap between the two steps. Both requests fall into the gap. | "It checked the calendar, then wrote the booking. Two steps. In between, a second patient walks in." |
| 4 | The fix | Diagram: claim a 90 second hold in the database, then write the booking, then confirm the hold. The database refuses any overlap. | "Now the slot is claimed first. The database itself refuses a second claim. It is not the AI's job to be careful. It is physically impossible." |
| 5 | Proof, in code | Terminal: `npm run test:booking-race`. Two bookings fire at once. Output: one confirmed, one "just taken". | "Same test as before. Two patients, one slot. One confirmed. One told the time was just taken, with the next times offered." |
| 6 | Proof, in the database | Supabase table `booking_holds`: one row for the winner. Then the loser's chat showing the next open times. | "This is the real practice database. One row. One patient." |
| 7 | Edge cases | Quick montage: overlapping 45 minute slot refused, back-to-back slots allowed, a cancellation frees the slot instantly. | "Overlaps are refused. Back-to-back is fine. Cancel, and the slot is free again." |
| 8 | Credit | Lower third: Bernard, with the line he approves. | "The database rule behind this was built by Bernard." |
| 9 | Close and tease | End card with the E03 title **[needed]**. | "Next time: [Episode 03 title]." |

## B-roll list
- Two phones side by side, WhatsApp open, shot over the shoulder. Film the real send at the same moment, a clapper or countdown helps.
- Screen recording: the race test in the terminal, large font.
- Screen recording: Supabase table `booking_holds` before and after the race. Blur nothing: the data is a test business or a single test patient only.
- Screen recording: the loser's WhatsApp reply offering the next listed times.
- Screen recording: the dashboard calendar showing a single booking at the slot.
- Hands on keyboard, reception desk ambience, optional.

Do not show real patient names, numbers or messages. Use test numbers only.

## Graphics list
1. Old flow diagram (check, then write, with the gap highlighted).
2. New flow diagram (claim, write, confirm, with the 90 second timer).
3. Timeline graphic: two requests on one clock, one gets the lock.
4. Terminal result card: "1 confirmed, 1 refused".
5. Lower third credit for Bernard.
6. End card: replace "Next: [Episode 02 title]" on E01 with the final title below, and add the E03 title to this one.

## Items before filming
1. Production code deploy. The database fix is live. The code that uses it is committed on branch `claude/wonderful-johnson-w7mriv` and is **not yet in production**. Someone with merge rights needs to merge it and redeploy. Until then the live bot still double books.
2. Confirm the live race on camera against a test business or a far-future date, never against a real patient slot.
3. Bernard's permission (message below).
4. Confirm E01's end card text and the final E02 title.

## Message to Bernard (draft, not sent)
> Hi Bernard. Episode 02 of the series is about the double-booking fix, the overlap rule and the 90 second hold that you built. It is the hero of the episode. Are you happy to be credited on camera by name, with a line like "built by Bernard"? If you would rather use a surname, a handle, or stay off screen, tell me and we will do that. We would like to film by [date]. Thanks, [name]

## Title options
- Two Patients, One Slot
- The Second Yes
- One Slot, One Lock
