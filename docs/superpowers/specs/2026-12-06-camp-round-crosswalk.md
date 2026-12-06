# My Youth Camp upgrade round, 6 Dec 2026: crosswalk

Every item id from the review, and where it goes. Task numbers are in `2026-12-06-camp-round-spec.md`, section 4.

- **258 ids** from `C:\dev\camp-review\cut\cut.json`: 40 asks, 46 ids decided by an ask, 124 default IN, 48 dropped, merged or backlog.
- **235 are built** (a task number, or the task of the item they were merged into). **23 are OUT**, each with its reason.
- The 9 backlog asks (EST-Q1, Q3, Q6, Q7, Q11, Q12, Q15, Q16, Q17) were answered on the board. They are listed under their cut ids ("EST Q-1" and so on) in the last table, with the pick.
- Checked by script against `cut.json` when this file was written: every id appears once, none is missing, none is extra, and every task number here is a task row in the spec.
- "Merged into X" means the cut folded the item into X; it is built by X's task.

## Asks on the board (40)

| id | item | where | note |
|---|---|---|---|
| DR-?1 | A Form import deletes everyone missing from the file. How should that be guarded? | W0.1 W0.2 W0.3 | Pick B: app + server, at 20 people or a quarter of the camp (ruled 6 Dec) |
| HB-?1 | Before camp: where does a church leader see what is still needed? | L5.2 | Pick A + note: small line, leaders without blue cards first, consents last (Home slot left by L2.5) |
| PE-?6 | One person screen and one Students list for every role? | L4.0 L4.1 L4.3 L4.4 | Pick A: one person screen, one Students list |
| CK-?1 | A late arrival at the door: where do leaders sign a child in to camp? | L3.6 | Pick A: Not on site fold with Sign in |
| CK-?5 | Check-in tap: show the result first, refresh after? | L3.0 L3.3 | Pick A: instant flip, 250 ms tick, 180 ms fold. Note on the notes button: L3.2 |
| HM-?7 | One nav shape for every role? | L2.0 L2.1 | Pick A: the nav table |
| DS-?5 | Give camp the look round YS just had? | L1.0 L1.1 L1.2 L1.3 | Pick A: full look lane |
| HB-?6 | "Who owes" for the director? | L5.4 | Pick A: Budget by church with names + Data filter |
| CK-?2 | "Add note" on every check-in row? | L3.2 | Pick B: 44 px icon button, sized per the CK-?5 note |
| CK-?3 | Director and zone leader: how do they see who is missing? | L3.7 | Pick B: list grouped by church with Call / Msg (pulse bars: L2.3) |
| PE-?1 | The Review step on church notes? | L4.5 | Pick B: Review only for sensitive notes |
| PE-?2 | Ringing a parent at night: where is the number? | L4.2 | Pick A (not rec B): number moves up; no phone icon on rows |
| PE-?3 | Where the student sleeps, on the at-camp profile? | L4.2 | Pick A: kind + the church rooms |
| PE-?4 | Prayer "disclosure" records: how does a director find the ones that need follow-up? | **OUT** | Pick A (not rec B): leave as is. No tick, no filter |
| PE-?5 | First aid's "Signed in only" tick? | L4.4 | Pick A: keep the tick, add "1 more not on site · Show" |
| HB-?2 | Show the amount owing to church leaders? | L5.3 | Pick C (not rec A): amount for director and admin only |
| HB-?3 | A blue card that expires before camp? | L5.1 | Pick A: show expiry, red if before camp, counts as needs blue card |
| HB-?5 | Where do cancel and refund live? | L5.5 | Pick A: Registration card on the director/admin person screen |
| DR-?2 | How fresh must the export be before Reset logs, Full reset or New Year? | L7.6 | Pick B: export newer than the latest record |
| DR-?3 | Year-end and setup screens? | L6.3 L6.4 | Pick B: Danger zone only + three wizard steps |
| DR-?5 | Login activity and Notification delivery: one "Who's ready" list? | L6.5 | Pick A: one "Who's ready" list |
| HM-?1 | The switch into and out of camp mode? | L2.5 | Pick B: manual switch, reminder line for admin and director |
| HM-?2 | The at-camp Home below the "Your day" card? | L2.3 | Pick C (not rec B) + note: church gets Now / Next and no More; zone leader, director, admin get B with More, Now / Next below the More tiles (ruled) |
| HM-?3 | Notices for first aid and prayer? | L7.4 L2.6 | Pick B: read-only Notices tab + push opt-in, camp-wide only (server L7.4, tab L2.6) |
| HM-?4 | Notices on Home? | L2.6 | Pick B: urgent from the last 24 h on Home, unread dot on the tab |
| HM-?5 | Where does Help live? | L2.7 | Pick B: "?" in the header, both modes (slot from L1.8) |
| DS-?1 | Camp's accent colour? | L1.1 | Pick B: flat purple #6d28d9 on the YS token names |
| DS-?2 | Camp's font? | L1.4 | Pick A: Plus Jakarta Sans served from the camp site |
| DS-?3 | The header? | L1.8 | Pick A: one-row header, Sign out visible |
| DS-?4 | The Home hero and the zone colour? | W0.5 L2.4 | Pick A: flat navy hero, zone dot (contrast fix in W0.5, full layout L2.4) |
| DS-?6 | The pre-camp Home title? | L2.4 | Pick A (not rec B): "Home" everywhere |
| XW-?20 | The 4 px coloured stripes on notice cards, incidents and the schedule? | L1.3 W0.6 | Pick B: dot on notice cards only (CSS only). Note: incident access check done (INC.md), fixes in W0.6 |
| XW-?38 | A test that tries every write route as every role? | L7.1 | Pick A: build the walk test |
| XW-?40 | A screenshot run as a ship gate for look changes? | LS.1 LS.2 | Pick A: screenshot run as a ship gate |
| EST-?2 | The "needs review" flag never clears. What should clear it? | L5.8 | Pick A: Mark reviewed + bulk clear; imports never clear |
| EST-?4 | Cancelled people in the accommodation export's Summary appendix? | L5.9 | Pick A (not rec B): names and church |
| EST-?8 | Features nobody used at camp 2026? | L7.5 | Pick B: keep scheduled and zone notices; remove dead tables and columns (open point 3 on "leaders-only") |
| EST-?9 | Incidents and first-aid logs with no signal? | L4.6 | Pick B: typed text kept on the phone, Send button, no auto retry |
| EST-?10 | Allow pinch-zoom? | L1.4 | Pick A: allow pinch-zoom |
| EST-?13 | Record failed logins? | L7.3 | Pick A: record failed logins (shown in L6.5) |

## Decided by an ask (46)

| id | item | where | note |
|---|---|---|---|
| DR-B1 | A small Form file deletes everyone not in it who has no ticket or payment yet | W0.2 W0.3 | DR-?1 B |
| DR-X1 | Deleting people from a Form import needs its own confirm, on the server | W0.2 | DR-?1 B |
| HB-Q2 | My Youth filter "Still needed" next to Gender and Grade | L5.2 | HB-?1 A |
| HB-X1 | "Still needed" as the church's pre-camp to-do | L5.2 | HB-?1 A |
| PE-X1 | One person screen for every role | L4.1 | PE-?6 A |
| HM-X3 | One Students screen for first aid and prayer | L4.4 | PE-?6 A |
| CK-B3 | Late arrival: the Check-in search dead-ends | L3.6 | CK-?1 A |
| CK-Q8 | "2 not on site" becomes a tap that opens the Not on site fold | L3.6 | CK-?1 A |
| CK-X1 | Late arrivals and "not on site" on the Check-in screen | L3.6 | CK-?1 A |
| CK-B2 | Tap feedback can wait on three network reads | L3.3 | CK-?5 A |
| CK-X2 | Instant flip, then refresh | L3.3 | CK-?5 A |
| DS-Q12 | Check-in tap motion: a 250 ms done state, then the row folds away | L3.3 | CK-?5 A |
| HM-Q7 | Admin tabs: Notices in, Data Import folded into Data | L2.1 | HM-?7 A |
| HM-X1 | The same nav shape for every role | L2.1 | HM-?7 A |
| DS-X3 | One camp style sheet in the YS mould | L1.1 L1.2 L1.3 | DS-?5 A |
| XW-14 | One token block, then a sweep of inline styles | L1.1 L1.2 | DS-?5 A |
| HB-X2 | "Who owes" for the director | L5.4 | HB-?6 A |
| CK-B5 | Director pulse bars do nothing on tap | L2.3 | CK-?3 B: zone bar opens church bars |
| CK-Q9 | Director pulse: tapping a zone bar opens that zone's church bars in place | L2.3 | CK-?3 B |
| CK-X3 | "Who's missing" for director and zone leader | L3.7 | CK-?3 B |
| PE-Q1 | Church at-camp profile: parent / guardian moves up under the medical block | L4.2 | PE-?2 A |
| PE-X2 | Contact sheet from the row | **OUT** | PE-?2 A: no phone icon or contact sheet on rows |
| PE-X3 | Show where the student sleeps at camp | L4.2 | PE-?3 A |
| PE-B3 | First-aid search hides off-site matches with no hint | L4.4 | PE-?5 A |
| HB-Q3 | Church profile: "Payment: $120 owing" instead of "Payment (not marked paid)" | L5.3 | HB-?2 C: amount on the director/admin view only; church keeps today's words |
| EST-10 | The SPA reads payment standing as only "owing" | L5.3 | Rides HB-?6 A and HB-?2 C |
| HB-Q7 | Show the blue card expiry when on file | L5.1 | HB-?3 A |
| HB-X3 | Act on the person where you find them | L5.5 | HB-?5 A |
| DR-Q4 | Data Export/Reset: one filled button; Reset logs and Full reset under a collapsed Dange… | L6.3 | DR-?3 B |
| DR-X2 | One "Camp year" admin page instead of four | **OUT** | DR-?3 B: no "Camp year" page |
| DR-X3 | "Who's ready" replaces Login activity + Notification delivery | L6.5 | DR-?5 A |
| HM-Q2 | Remove Home tiles that repeat a tab; the rest become one list card | L2.3 | HM-?2 C |
| HM-Q10 | Now / Next from the schedule on the at-camp Home | L2.3 | All roles (ruled); below the More tiles for zone leader, director, admin |
| DS-X2 | Calm Home: flat hero, tiles become one list | L2.3 L2.4 | HM-?2 C + DS-?4 A |
| HM-X4 | One "Camp info" screen at camp: Schedule · Devotional · Help | **OUT** | HM-?5 B: no "Camp info" screen |
| DS-B6 | The font can drop out offline | L1.4 | DS-?2 A |
| HM-Q6 | Header: plain text instead of four pills | L1.8 | DS-?3 A |
| DS-X1 | Header: one row, no badge soup | L1.8 | DS-?3 A |
| XW-18 | Header badges become plain text; 44 px Sign out | L1.8 | DS-?3 A |
| HM-Q1 | Replace the 290 px gradient hero with one status line | **OUT** | DS-?4 A keeps a hero |
| DS-B1 | Yellow-zone hero text is unreadable | W0.5 | DS-?4 A; full hero layout in L2.4 |
| DS-Q9 | One name for Home | L2.4 | DS-?6 A |
| XW-20 | No 4 px left stripes; use a dot | L1.3 | XW-?20 B |
| XW-38 | A walk test that drives every write route as every role | L7.1 | XW-?38 A |
| XW-40 | A screenshot run before ship | LS.1 | XW-?40 A |
| EST-6 | Drop always-empty columns and the empty zones/groups tables | L7.5 | EST-?8 B: only columns and tables with no reader; the drop migration waits until after Ship B |

## Default IN (124)

| id | item | where | note |
|---|---|---|---|
| CK-B1 | The Undo bar covers the next rows' Check in buttons | L3.4 |  |
| GIF-B1 | The "No signal" banner shows about 1.5 s after the signal drops | L3.5 |  |
| GIF-B2 | Offline, the Check-in screen changes shape | L3.5 |  |
| CAP-B6 | Pre-camp preview: a check-in circle can be selected and offers "Confirm 1 sign-in" | L3.8 |  |
| CK-Q1 | Search box first, under the session strip; filters after it | L3.1 |  |
| CK-Q2 | After a Check in tap the keyboard stays up and the typed name is selected | L3.4 |  |
| CK-Q3 | One count, said once: "10 to go · 2 not on site" | L3.1 |  |
| CK-Q4 | Offline: one banner, not two | L3.5 |  |
| CK-Q5 | Back online: say it worked, once | L3.5 |  |
| CK-Q6 | Undo says what it did: "Undone: Zoe Tran" for 2 s | L3.4 |  |
| CK-Q7 | A finished session reads as past | L3.1 |  |
| CK-Q10 | While a check-in window is open, zone leader and director Home shows the pulse first | L2.3 |  |
| CK-Q11 | Footer note, three sentences, becomes one | L3.1 |  |
| CK-Q12 | Help tip cut to "Tap a name to check them in. • marks the session now." | L3.1 |  |
| CK-Q13 | One list with 1 px dividers instead of a card per child | L3.1 |  |
| CK-Q14 | The saved offline list keeps gender | L3.5 |  |
| CK-X4 | Show which taps are only on this phone | L3.5 |  |
| PE-B1 | A help tip shows a literal "&amp;" | L4.4 |  |
| PE-B2 | An empty call button when a leader contact has no number | L4.2 |  |
| PE-B4 | First aid's masked parent number has no "Reveal" word | L4.2 |  |
| PE-B5 | Prayer "Notes on this student (N)" over-counts | L4.5 |  |
| PE-B6 | Church profile shows raw category codes | L4.2 |  |
| PE-B7 | Pre-camp profile says things twice | L4.2 |  |
| GIF-B3 | A saved note does not show on the profile until it is reopened | L4.5 |  |
| GIF-B4 | After saving a first-aid log the screen returns to the top with the new log out of view | L4.6 |  |
| PE-Q2 | Drop the 340 px gradient hero on the church profile for a one-line name strip | L4.1 |  |
| PE-Q3 | Compress consents to one row and one hint | L4.2 | Safety wording: listed in SAFETY-WORDS.md |
| PE-Q4 | After Reveal, show Call and Msg for the number; drop the toast that repeats it | L4.2 |  |
| PE-Q5 | Reveal audit text: "Tap to show. Each look is logged." | L4.2 | Safety wording |
| PE-Q6 | First aid and prayer screens have two Backs: remove the in-page one | L4.4 |  |
| PE-Q7 | First-aid log form keeps a one-line strip: "Type 1 diabetes · Medical consent: Not gran… | L4.6 |  |
| PE-Q8 | First-aid and prayer form errors show under the empty field and name it | L4.6 |  |
| PE-Q9 | One word per thing | L4.7 |  |
| PE-Q10 | Prayer records wear a lavender "Prayer" tag, not a red warning | L4.5 |  |
| PE-Q11 | Notes feed: wrap long names, tap a card to open the student, no repeated church | L4.5 |  |
| PE-Q12 | Paint the profile at once, then fill the notes | L4.1 |  |
| HB-B2 | The "KEPT, needs review" warning sends admins to the wrong screen, 25 times | W0.4 | Message text only; warning code unchanged |
| HB-B3 | Refund has no confirm and no check against what was paid | L5.5 | Money |
| HB-B4 | Blue card "collected" cannot be undone in the app, and is shown twice | L5.6 |  |
| HB-B5 | Accommodation empty states say the opposite of the truth | L5.7 |  |
| HB-B6 | A church with 0 leaders gets a green "Blue cards ✓" | L5.1 |  |
| HB-B7 | Leader contacts card says "Set ›" after the contacts are saved | L5.6 |  |
| HB-B8 | Tent City wording: "Leaders Total: 1 Regos in 1 Tents" | L5.7 |  |
| CAP-B4 | "1 leaders": wrong plural in director and church counts | L5.7 |  |
| CAP-B5 | A registrant with no church shows as a blank name | L5.7 |  |
| HB-Q1 | Name what is missing on the row: "Needs: payment, consent" in place of "1 still needed" | L5.1 |  |
| HB-Q4 | Drop the duplicate count card on Home | L2.5 |  |
| HB-Q5 | My Youth on a phone: fold the stats card to one line that opens it | L5.2 |  |
| HB-Q8 | Data screen "All records" gains "Cancelled" | L5.4 |  |
| HB-Q9 | Budget hero explains its count: "23 students (1 cancelled) · 4 leaders" | L5.4 | Money |
| HB-Q11 | Accommodation statuses in a director's words | L5.7 |  |
| DR-B2 | Creating a church from the import preview ignores the password the admin typed | L6.1 |  |
| DR-B3 | "Create church + accounts" throws away the new passwords | L6.1 |  |
| DR-B4 | Reset logs sheet points at a button that no longer exists | L6.3 |  |
| DR-B5 | Rollover result says leaders "then set their own password"; they cannot | L6.3 |  |
| DR-B6 | Account row buttons clipped at 1280: "Passw", "Previe" | L6.2 |  |
| DR-B7 | Setup Wizard repeats its titles and contradicts its own order | L6.4 |  |
| DR-B8 | Dev history in admin help | L6.6 |  |
| DR-B9 | Login activity gives two different counts | L6.5 | Folded into Who's ready |
| CAP-B1 | "Discard what you typed?" pops up after a notice is sent | L2.6 |  |
| CAP-B7 | Three known console errors on normal use | L6.7 |  |
| DR-Q1 | Import preview: open the "will be deleted" group, collapse "kept"; "Will delete 33 peop… | W0.3 |  |
| DR-Q3 | The Confirm button says what it does: "Import: add 2, update 0" | W0.3 |  |
| DR-Q5 | Accounts: "All login passwords" moves from the top to a collapsed card under the lists | L6.2 |  |
| DR-Q6 | Setup Wizard gets its missing last steps | L6.4 |  |
| DR-Q7 | Import help line: "Always export every submission. Anyone missing from the Form file is… | W0.3 |  |
| HM-B1 | First aid / prayer: Back on the landing screen wipes the search | L1.9 |  |
| HM-B2 | The Check-in tab count badge is dead code; Notices has no unread mark | L2.6 |  |
| HM-B3 | Zone leader sees Delete on notices the server will refuse | W0.6 | = INC-1; follows INC-2 (ruled keep) |
| HM-B4 | A director on a phone at camp cannot reach Budget or Accommodation | L2.2 |  |
| HM-B5 | Notices empty state promises church updates and talks about the system | L2.6 |  |
| HM-B6 | Pre-camp countdown goes negative: "-158 days to go" | L2.4 |  |
| HM-B7 | "Hi Yellow", "Hi Camp", "Hi Victory Church" | L2.4 |  |
| CAP-B2 | Notices flashes "No pre-camp notices yet" for about a second before the list loads | L2.6 |  |
| CAP-B3 | Empty login submit shows the wrong-password sentence | L1.10 |  |
| HM-Q4 | Pre-camp "Preview at-camp view" becomes a plain row at the bottom of Home | L2.5 |  |
| HM-Q5 | "Testimonies" twice with two meanings: name them by the job | L2.3 |  |
| HM-Q8 | Mode-switch sheet in plain words | L2.5 | Safety wording |
| HM-Q9 | "Your day" card stays after the last child is in | L2.3 |  |
| HM-Q11 | Hide the "Frequently asked" heading when the FAQ is empty | L2.7 |  |
| HM-Q12 | Sidebar items, Home tiles and Sign out become real buttons | L1.9 |  |
| DS-B2 | Buttons are not in the app font | W0.5 |  |
| DS-B4 | Budget has a star icon before camp (the star is Testimonies) | L2.1 |  |
| GIF-B5 | Every toast sits over the header: badges, Back and Sign out | L1.6 |  |
| DS-Q1 | Tell phones the app is light-only; white status bar | L1.4 |  |
| DS-Q2 | Fewer heavy weights: 600 for labels and buttons, 700 for titles, 800 only for the hero … | L1.3 |  |
| DS-Q3 | Red only for danger: "Sign out of camp" becomes an outline button | L4.2 |  |
| DS-Q4 | Year badge as tint plus text, still pink / blue | L1.3 |  |
| DS-Q5 | "medical" pill becomes "· Medical" after the name | L1.3 |  |
| DS-Q6 | Hint text on the page background passes contrast | L1.3 |  |
| DS-Q7 | Empty states: one plain line, no card | L1.3 |  |
| DS-Q8 | Hub "By ministry" table: a "Guys · Girls" key; wrap long church names | L5.7 |  |
| DS-Q11 | Admin Accounts help cut to one line | L6.2 |  |
| DS-Q13 | Steady-width digits on counts that change in place | L1.3 |  |
| XW-1 | One feel kit: one press state, a busy() helper, a "Saved" tick, an error line under the… | L1.5 |  |
| XW-2 | One toast: bottom, above the nav and keyboard, errors stay until tapped, Undo inside it | L1.6 | The check-in Undo bar moves in L3.4, not here |
| XW-3 | One status vocabulary: Waiting to send / Sending… / Saved / Not sent | L3.5 |  |
| XW-4 | Sign in shows "Signing in…" and disables the button | L1.10 |  |
| XW-5 | Open the screen first, fill it after | L1.9 | Helper in L1; lanes use it on their screens |
| XW-6 | Back restores your scroll position | L1.9 |  |
| XW-7 | Sheets: swipe down closes, motion in and out, a repaint does not replay the entrance | L1.7 |  |
| XW-8 | A failed read says it is showing last-known data | L1.9 |  |
| XW-11 | One list card with 1 px dividers on My group and first-day sign-in too | L3.1 |  |
| XW-15 | No gradients or glows in chrome; flat colour | L1.3 |  |
| XW-16 | Sentence case; no uppercase micro-labels | L1.3 L8.2 | CSS in L1.3, strings in L8.2 |
| XW-17 | Pills only for 1-2 words; sentences become dot + text | L1.3 |  |
| XW-19 | Visible card edges; input edges that pass contrast | L1.3 |  |
| XW-21 | Hover styles only where hover exists | L1.3 |  |
| XW-23 | Bottom sheet below 600; centred dialog with a close button from 600 | L1.7 |  |
| XW-27 | Ctrl/Cmd+Enter saves a note | L4.5 |  |
| XW-28 | One keyboard-height variable; anything fixed at the bottom sits above the keyboard | L1.6 |  |
| XW-29 | One plain name per screen, used everywhere | L8.2 |  |
| XW-32 | An empty search says when a filter is hiding the match | L3.6 |  |
| XW-33 | An independent words pass, last, on the final screens | L8.1 L8.2 L8.3 |  |
| XW-34 | Only names the reader knows: no "the camp server", "Back office" | L8.2 |  |
| XW-35 | Account rows keep the everyday actions; Delete moves inside Edit | L6.2 |  |
| XW-36 | A stale settings tab is refused: "Settings changed on another device. Reload." | L6.6 |  |
| XW-39 | One text schema: trim, refuse whitespace-only, strip direction-control characters | L7.2 |  |
| EST-7 | Remove the two dead empty sections in the SPA | L1.11 |  |
| EST-8 | Service-worker hygiene: a test that the API pattern matches the router | L7.10 |  |
| EST-9 | The known small nits from the 7 Nov round | L4.2 L4.4 L2.3 L7.12 | Split: profile and search nits L4, pulse nit L2.3, NIT-3 L7.12 |
| EST-12 | Three small test gaps | L5.10 | The three small gaps only; the fetch-mocking harness is not in |
| EST-13 | Check every override field has a clear in the UI, then close the item | L5.5 | Money |
| EST-14 | Save the camp-mode lock SQL and a dry-run restore-presence script in the repo | L7.10 |  |

## Dropped, merged or backlog in the cut (48)

| id | item | where | note |
|---|---|---|---|
| CK-B4 | Per-row sync dots are dead code | L3.5 | Merged into CK-X4 |
| HB-B1 | A short Form import deletes most of the camp behind the normal button | W0.2 | Merged into DR-B1 |
| HB-Q6 | Blue card: one row with Undo | L5.6 | Merged into HB-B4 |
| HB-Q10 | Refund confirm sheet | L5.5 | Merged into HB-B3 |
| HB-Q12 | Import preview: one line per group, names as a list | W0.4 | Merged into HB-B2 |
| HB-Q13 | Leader contacts card shows what is set | L5.6 | Merged into HB-B7 |
| HB-X4 | Import delete guard | W0.2 | Merged into DR-?1 |
| DR-Q2 | KEPT group: the sentence once, then names | W0.4 | Merged into HB-B2 |
| DR-Q8 | Phantom church form: drop Username and Password | L6.1 | Merged into DR-B2 |
| DR-Q9 | Mode switch sheet names the date and the effect on leaders | L2.5 | Merged into HM-Q8 |
| HM-Q3 | Delete the second count card on pre-camp Home | L2.5 | Merged into HB-Q4 |
| HM-X2 | "Still to sort" on the pre-camp Home | **OUT** | Was option B of HB-?1 (a card); A picked. The need is met by L5.2 |
| DS-B3 | "Hi Yellow", "Hi Camp" | L2.4 | Merged into HM-B7 |
| DS-B5 | Back chevron on top-level screens | L1.9 | Merged into HM-B1 |
| DS-Q10 | Hub church Home says registrations twice | L2.5 | Merged into HB-Q4 |
| XW-9 | Search box first on the door screen | L3.1 | Merged into CK-Q1 |
| XW-10 | Keyboard stays up after a Check in tap | L3.4 | Merged into CK-Q2 |
| XW-12 | A row shows only the action that fits its state | L3.2 | Merged into CK-?2 |
| XW-13 | Two-column check-in from 1024 | **OUT** | Dropped in the cut: few check-ins on wide screens |
| XW-22 | Calm Home: the main job on top | L2.3 | Merged into HM-?2 and CK-Q10 |
| XW-24 | Every nav item and Sign out reachable by Tab | L1.9 | Merged into HM-Q12 |
| XW-25 | Three breakpoints, targets by pointer | **OUT** | Dropped in the cut: no broken breakpoint found. The 44 px Sign out target ships in L1.8 |
| XW-26 | Student opens in a pane beside the list from 1024 | **OUT** | Dropped in the cut: XW-6 gives most of the value |
| XW-30 | One sheet per person with Call and Msg for each number | L4.2 | Merged into PE-Q4; the row sheet half went out with PE-X2 |
| XW-31 | One filter state shared between screens | **OUT** | Dropped in the cut: a carried filter would hide children on Check-in |
| XW-37 | Destructive year-end actions in one Danger zone | L6.3 | Merged into DR-?3 |
| EST-1 | Split public/index.html into script files | **OUT** | Ruled deferred (ARCH Q2) |
| EST-2 | Atomic wipe and restore | **OUT** | Ruled deferred (ARCH Q2) |
| EST-3 | One audited-reveal module | **OUT** | Ruled deferred (ARCH Q2) |
| EST-4 | Delete the "departed" lifecycle state | **OUT** | Ruled deferred (ARCH Q2) |
| EST-5 | Route floors as data | **OUT** | Ruled deferred (ARCH Q2); the walk test (L7.1) is the nearer step |
| EST-11 | Cap the "kept, needs review" warnings | W0.4 | Merged into HB-B2 |
| EST-15 | Download timeout covers headers only | **OUT** | Deferred in Phase B (B-13) |
| CK-?4 | Recommendation was "keep today" (offline list for church logins only, D-13). No evidenc… | **OUT** | Not asked: keep today (offline list for church logins only, D-13) |
| DR-?4 | Recommendation was "keep" (directors keep import:run). DR-?1 makes the delete step expl… | **OUT** | Not asked: directors keep import:run; W0 makes the delete explicit |
| HB-?4 | Merged into DR-?1. | W0.2 | Merged into DR-?1 |
| HM-?6 | Merged into HB-?1. | L5.2 | Merged into HB-?1 |
| EST Q-1 | Import name matching: Form matching lowercases within a church and needs the phone to a… | L7.9 | Asked as EST-Q1, pick A: dry-run report first; live matching unchanged |
| EST Q-3 | Should the accommodation lock also block the per-person accommodation override (PATCH /… | **OUT** | Asked as EST-Q3, pick A: leave as is |
| EST Q-5 | Merged into HM-?1 (end-of-camp state and reminders). | L2.5 | Merged into HM-?1 B |
| EST Q-6 | How long do minors' medical, first-aid and note records stay in the app after the final… | **OUT** | Asked as EST-Q6, pick A (not rec B): leave as is, no written policy |
| EST Q-7 | Full reset and New Year delete everyone. Should they keep overrides, refunds and cancel… | L7.7 | Asked as EST-Q7, pick A: Full reset keeps overrides, refunds, cancellations; New Year clears |
| EST Q-11 | Three people wrote all 195 first-aid records at camp 2026. Should the app spread first-… | **OUT** | Asked as EST-Q11, pick A: leave as is |
| EST Q-12 | Camp-day safety net: there is no staging path, no error alert, and nobody has checked t… | L7.11 | Ruled backlog: entry in docs/PLANNED-IMPROVEMENTS.md only |
| EST Q-14 | Merged into DR-?3 (year-end screens) and DR-?5 (login + delivery screens). | L6.3 L6.5 | Merged into DR-?3 B and DR-?5 A |
| EST Q-15 | Budget maths lives twice (server and app), pinned by a parity test. Make one the only c… | **OUT** | Asked as EST-Q15, pick A: not now |
| EST Q-16 | 70 extra check-in "in" events from 28 Sep inflate the export totals. What happens to them? | L7.8 | Asked as EST-Q16, pick A: mark excluded, keep the rows |
| EST Q-17 | Three security leftovers never ruled: sessions survive a password change, the login rat… | **OUT** | Asked as EST-Q17, pick D (not rec A): leave as is |

## Added by the incident access check (INC.md, 6 Dec)

Not in `cut.json`. Asked for by Thomas's note on XW-?20.

| id | item | where | note |
|---|---|---|---|
| INC-1 | Zone leader sees Delete on notices the server refuses | W0.6 | Same fix as HM-B3: Delete per card |
| INC-2 | A zone leader can delete a director's zone notice for their own zone | W0.6 | Ruled keep: zone leader may delete own-zone notices. Pinned by a test |
| INC-3 | Deleting an incident leaves its alert live for up to 12 h | W0.6 | Alert id derived from the incident; delete removes both |
| INC-4 | The zone leader who logged an incident can set its alert to never expire | W0.6 | One guard; one test |
