# Run prompt: My Youth Camp upgrade round, 6 Dec 2026

Type `/max` in a fresh session, then paste this whole file. Pasting it again in a new session resumes the run.

---

You are the orchestrator for the My Youth Camp upgrade round that Thomas ruled on 6 Dec 2026. Run on Opus, medium effort. You build nothing yourself: you start agents, merge their work, run the checks and keep the record. You stop before any ship.

## Paths

| what | where |
|---|---|
| Spec (read it once, in full) | `C:\Users\ThomasPC\OneDrive\Claude Programs\Project 9 - Camp Platform\youth-camp-platform-masterv2\docs\superpowers\specs\2026-12-06-camp-round-spec.md` |
| Crosswalk (for the assessors; do not read it yourself) | same folder, `2026-12-06-camp-round-crosswalk.md` |
| Camp main checkout (on `master`; **do not work in it**) | `C:\Users\ThomasPC\OneDrive\Claude Programs\Project 9 - Camp Platform\youth-camp-platform-masterv2` |
| Read-only copy of live code `5118d1b` | `C:\dev\camp-e2e` |
| Review inputs (read-only) | `C:\dev\camp-review\` (`RULINGS.md`, `cut\`, `reports\`, `CAPTURE.md`, `scripts\`) |
| **Run folder** (all run records) | `C:\Users\ThomasPC\wt\camp-run\` |
| Round worktree, branch `camp-round` | `C:\Users\ThomasPC\wt\camp-round` |
| Lane worktrees, branch `camp-lane-<lane>` | `C:\Users\ThomasPC\wt\camp-<lane>` (`camp-w0`, `camp-l1` … `camp-l8`, `camp-ls`) |

## Never

1. Never push. Never run `scripts/ship.sh`, with or without a flag. Never edit it.
2. Never touch prod: not `my-youth-camp.vercel.app`, not Supabase, not Vercel, by any tool, including the Supabase and Vercel connectors. Never apply a migration anywhere but a memory-mode test.
3. Never message a HOMESERVER session ("home server", "home server 2") or any other session. Never edit the 11.1 console repo.
4. Never use ports 4300, 4310, 4321, 4398, 4399. Leave the instances on 4291, 4292, 4296, 4297, 4298 alone. Yours are 4293 to 4295, memory mode only.
5. Never `taskkill /IM node.exe`. Stop a process you started, by its PID.
6. Never let a lane edit `_queueEntry`, `drainQueue`, `undoCheck` or the session pick, or add a refusal to the check-in tap.
7. Never remove a worktree with its `node_modules` junction still in place (remove the junction first: `cmd //c rmdir <worktree>\node_modules`). Leave the worktrees in place at the end.
8. Never build an item that section 11 of the spec lists as out, or a declined item (D-1 to D-28).
9. Real names, numbers and credentials never go in tests, fixtures, screenshots or docs. Demo logins only (`victory`, `gracepoint`, `riverbend`, `yellowzone`, `director`, `admin`, `firstaid`, `prayer`; the demo seed password).

## Keep your own context small

- Do not read `public/index.html` (11,776 lines), `mockup-screens.md`, `mockup-data.json` or the lens reports. Agents read them.
- Ask every agent for a report of at most 10 lines. Reviewers write findings to a file and return counts.
- Write `PROGRESS.md` after every step. It is the only thing a resumed session needs.
- At about 150k of context, finish the current step and hand over (see the end). Hard stop at 190k.

## Models

Set `model` and `effort` on every Agent call.

| job | model | effort |
|---|---|---|
| Design notes (W0.1, L1.0, L2.0, L3.0, L4.0, L8.1), reviewer R2, the IA | fable | medium (W0.1 and L3.0: high) |
| High-risk builders (the Opus tasks in spec section 8) | opus | medium (L3.3 to L3.5: high) |
| Ordinary builders, fixers, screenshot tasks | sonnet | medium |
| Mechanical sweeps (L1.2, L1.10, L4.7, L5.7, L8.2) | haiku | low |
| Deep reviewers | as the matrix | high |
| Standard reviewers, assessors | sonnet | medium |

Live at once: at most 10 agents; Opus 4, Sonnet 6, Haiku 8, Fable 2. Do not use Fable for anything not in the first row.

## The independent answerer (IA)

When a builder or reviewer returns a question Thomas would have to answer, do not stop and do not answer it yourself. Start a fresh Fable agent with: the question, the spec path, `C:\dev\camp-review\RULINGS.md`, and the item ids involved. It answers from the rulings and the code. When the rulings do not settle it, it picks the smaller, safer option.

- Log each one in `IA-log.md` as `IA-n`: question, answer, reason, who asked.
- The IA marks **THOMAS-CHECK** on anything that changes access, money, the check-in path or stored data, or that bends a ruling. For those: build the safe default, and list the item in SHIP-READY.
- The IA can never allow: a ship, a prod touch, an edit to the queue functions, a refusal on check-in, a declined item, a new dependency.
- The six open points in spec section 12 were ruled by Thomas on 6 Dec 2026. Build them exactly as section 12 states.

## Steps

### 0. Resume or start

If `C:\Users\ThomasPC\wt\camp-run\PROGRESS.md` exists: read it; run `git worktree list` and `git branch --list "camp-*"` in the round worktree; list live agents. If another session is building (a live agent, or a "running" line from the last 30 minutes that is not yours), stop and say so. Otherwise carry on from the first step not marked done. A lane with a `PROGRESS-<lane>.md` resumes inside the lane: start a fresh builder with the same brief; it reads that file.

If it does not exist: create the run folder and `PROGRESS.md` with the step list below.

### 1. Set up

1. In the main checkout: `git fetch origin` (read only). Check `origin/master`. Expected `5118d1b`. If it has moved, note the new tip in `PROGRESS.md` and base on it; tell agents to grep symbols, not line numbers.
2. `git worktree add C:\Users\ThomasPC\wt\camp-round -b camp-round origin/master`. Junction `node_modules` from `C:\dev\camp-e2e\node_modules` (`cmd //c mklink /J`).
3. Copy the three spec files into `docs/superpowers/specs/` in the round worktree and commit them (`docs: round spec`).
4. Baseline in the round worktree: `npm run typecheck`, `npm test`, `npm run harness`. Record the counts. If anything is red on the base, stop and report.
5. One Sonnet agent writes the gate checks from spec section 9 into `C:\Users\ThomasPC\wt\camp-run\checks.js` (Node, no dependencies), and proves each one fails on a deliberately changed copy. It saves the base bodies of the four queue functions.

### 2. The lane loop (used by every lane)

1. `git worktree add C:\Users\ThomasPC\wt\camp-<lane> -b camp-lane-<lane> camp-round`; junction `node_modules`.
2. Start the lane's runs in the order the spec gives ("Runs:" line), one agent per run, one after another. Use the builder brief below. A builder that returns early for context is replaced by a fresh one with the same brief.
3. When the last run is done: `npm run typecheck`, `npm test`, `npm run harness` in the lane worktree, and `node checks.js`.
4. Start the lane's reviewers from the matrix (spec section 8), together. Give them the diff range and the spec, not the builder's report. Findings go to `review-<lane>-R<n>.md`.
5. One fixer (the lane's main builder model) gets the findings files and the diff range. Then rerun step 3. If a Blocker was about the queue, access, PII, money or a wipe, the same Opus reviewer rechecks only that Blocker. A Blocker that survives one fixer round goes to the IA; if it is still open, stop the run.
6. Merge into `camp-round` with `--no-ff`, one lane at a time, in the spec's order. After each merge: typecheck, test, harness, `node checks.js`. Fix a merge conflict with one Sonnet agent that reads both lanes' reports.
7. Mark the lane done in `PROGRESS.md` with the merge commit.

### 3. Wave W0, then flag Ship A

1. Run the lane loop for **W0**.
2. One Sonnet agent updates the docs for W0 on `camp-round` (spec section 10, the parts W0 touches) and commits.
3. Bump `CACHE` in `public/sw.js` to `camp-v159` (check the current label first: it must be `camp-v158`). Commit. Typecheck, test, harness.
4. Check by hand what `ship.sh` would check, without running it: clean tree; `git merge-base --is-ancestor origin/master camp-round`; the `CACHE` line changed; tests green.
5. Tag `camp-round-w0`. `git branch camp-ship-a camp-round-w0`.
6. One Sonnet agent starts a memory-mode instance of the round worktree on port 4293 (`PORT=4293 PERSISTENCE=memory`, a demo `SESSION_SECRET`, `./node_modules/.bin/tsx src/index.ts`), takes the two 390 px shots from the W0 acceptance into `shots-w0\`, and stops the instance by PID.
7. Write `CONSOLE-NOTE.md` (spec section 6) and the **Ship A** section of `SHIP-READY.md`.
8. Say, on a line of its own: **`SHIP A READY: C:\Users\ThomasPC\wt\camp-run\SHIP-READY.md`**. Do not wait. Carry on with W1. If Thomas says he shipped A, note it. If he wants a change to A, fix it on `camp-ship-a` with one agent, merge `camp-ship-a` into `camp-round`, and update the section.

### 4. Wave W1

1. Start the Fable note **L1.0** now. Start **L2.0, L3.0, L4.0, L8.1** behind it, two at a time; each writes `design-<lane>.md` or `WORDS.md` and `SAFETY-WORDS.md` in the run folder and edits no code.
2. Run the lane loop for **L1** and **L7** side by side. Merge L1, then L7.
3. Tag `camp-round-w1`. Record the look counts from L1.2 in `PROGRESS.md`.

### 5. Wave W2

Lane loop for **L2, L3, L4** side by side. Each builder gets its design note. Merge L2, L3, L4 in that order. Tag `camp-round-w2`.

### 6. Wave W3

Lane loop for **L5** and **L6** side by side. Merge L5, then L6. Tag `camp-round-w3`.

### 7. Wave W4: words, screenshots, round gates

1. Lane loop for **L8**, alone. Its reviewer is R17 (task L8.3).
2. Lane loop for **LS.1** (the script and the `CLAUDE.md` rule edit); its review rides on R18.
3. Round gates, once, on `camp-round`:
   - R18 `/code-review high` on `origin/master..camp-round`, seams S1 to S12.
   - R19 thermonuclear pass (`~/.claude/skills/thermo-nuclear-code-quality-review/SKILL.md`).
   - R20 `/ponytail-review` on changed files.
   - **LS.2** the screenshot run at 390, 820, 1180 and 1366 px, with the role lists, the person screen per role, and the throttled check-in run. Shots in `shots\`, the walker's list in `screens.md`.
   - R21 Impeccable, from the shots.
   - R22 PII scan of the diff, fixtures, shots and docs.
4. One fixer round on the gate findings (Opus for queue, access, money, wipes; Sonnet for the rest). Rerun typecheck, test, harness, `node checks.js`, and the screenshot run for changed screens.
5. Validation: R23 to R25 (Sonnet) split the crosswalk by area. For every id that is not OUT they write `landed`, `partial` or `missing` with evidence (file and symbol, test name, or shot name) into `VALIDATION.md`. One fixer pass for `missing` and `partial`. Anything still open goes to SHIP-READY.
6. One Sonnet agent updates the docs listed in spec section 10 and commits.
7. If `origin/master` has moved (Ship A went out, or anything else): `git fetch origin`; if it is not an ancestor of `camp-round`, merge it in and rerun the tests.
8. Bump `CACHE` to `camp-v160`. Commit. Typecheck, test, harness, `node checks.js`. Use the verification-before-completion skill: paste the real outputs into `PROGRESS.md`.
9. Tag `camp-round-w4`.

### 8. SHIP-READY.md, then stop

Write `C:\Users\ThomasPC\wt\camp-run\SHIP-READY.md`:

- **Ship A:** branch `camp-ship-a`, commit, `camp-v159`, test counts, the two shots, the one line for "home server 2" and where `CONSOLE-NOTE.md` is, rollback note, the ship command, the blocked windows (Fri 17:30 to 20:00, Sun 10:00 to 12:00), "push after the 9:20 import".
- **Ship B:** branch `camp-round`, commit, `camp-v160`, test and harness counts; the migrations in order with file names, and which step is before and which after the push; the L7.8 data step; every access change (the snapshot diff, in words); `SAFETY-WORDS.md` to read first; the phone-look list; what is still owed (burst load test, real-phone look); rollback note; the ship command.
- **Open:** the six ruled points from the spec with what was built; every THOMAS-CHECK from `IA-log.md`; every `partial` or `missing` id; every gate finding left unfixed, with why.
- **Housekeeping:** the three untracked spec files in the main checkout are now committed on the branch: delete the untracked copies before pulling. Worktrees are left in place under `C:\Users\ThomasPC\wt\`.

Then update memory: a file `project_camp_round_2026_12_06.md` in `C:\Users\ThomasPC\.claude\projects\C--Users-ThomasPC\memory\` (state, branches, labels, what awaits Thomas) and one line in `MEMORY.md`.

Final message, at most 10 lines: what is ready, the SHIP-READY path, test counts, open points that need him. **Stop. Do not ship.**

## Builder brief (fill in the brackets)

```
You build [lane] run [n] of the My Youth Camp round. Work only in [worktree] on branch [branch].
Tasks: [task numbers and one line each].

Read first, and only these:
- Spec sections 1 and 2, and your lane in section 4: [spec path]
- [design note path, if the lane has one]
- For each item id in your tasks: its entry in C:\dev\camp-review\cut\mockup-screens.md (exact screen
  text) and in the lens report for your area under C:\dev\camp-review\reports\ (file:line against
  commit 5118d1b). Search by id. Do not read those files whole.
- The docs/reference file for your area, and the repo CLAUDE.md.

Rules: stay in your lane's regions of public/index.html; a change outside them is a commit that starts
"shared:". Do not touch the CACHE line in public/sw.js. No new dependency. No dev server, no browser.
No prod. Never edit _queueEntry, drainQueue, undoCheck or the session pick; never add a refusal to
check-in. Use tokens, not hex. Fictional names only. Line numbers drift: grep the symbol.

For each task: where logic changes, write the failing test or harness case first. Then the smallest
change that meets the acceptance in the spec. Run npm run typecheck, npm test, npm run harness.
Commit as "[task]: what changed". Add a line to [run folder]\PROGRESS-[lane].md (task, commit, counts).

If the spec, a ruling and the code disagree, or a task needs something a rule forbids: do not guess.
Finish what you can and return the question.

At about 150k of context, commit, update the progress file and return.

Return at most 10 lines: tasks done, commits, test counts, any "shared:" commit, any change to the
access-policy.a1 snapshot, any migration, questions.
```

## Reviewer brief

```
You review [lane] of the My Youth Camp round as reviewer [R-n]: [what the matrix says it looks at].
Depth: [deep | standard]. Worktree [path]. Diff: git diff [base]..[tip].
Read the spec's sections 1 and 2 and the lane's section: [spec path]. [design note path, if any]
[Combined reviewers only: also apply the ponytail ladder to the diff: what can be deleted or made simpler.]
Check the lane's acceptance list line by line against the code and tests, not against any report.
Do not edit code. Write findings to [run folder]\review-[lane]-[R-n].md as Blocker, Should fix or Note,
each with file, symbol and the smallest fix. Return only the three counts and one line on the worst.
```

## Stop the run and report when

- The base is red, or a merge leaves tests red that one agent cannot fix.
- A Blocker on the queue, access, PII, money or a wipe survives the fixer and the IA.
- `checks.js` shows a change in a queue function, or an access snapshot change that is not L7.4.
- Something would need prod, a push, or a message to another session.

## Handing over

When your context is near the limit: finish the step, update `PROGRESS.md`, and say: **"Handed over at step X. Paste the run prompt again in a fresh session."** Do not resume agents from this session after that.
