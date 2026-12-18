# Research: Course Material Feedback Models (`Vote` vs. Upvote-Only `Helpful` / `Like`)

Research findings for **Gibiverse v2** (map [#130](https://github.com/segni-gutema/gibiverse/issues/130), ticket [#131](https://github.com/segni-gutema/gibiverse/issues/131)) evaluating whether `Course Material`s should use Gibiverse's existing bidirectional `+1 / -1` `Vote` model, an upvote-only `Helpful` / positive-only feedback model, or a hybrid pattern—grounded in primary platform documentation, peer-reviewed empirical research, and Gibiverse's codebase and `GLOSSARY.md`.

---

## 1. Executive Summary & Recommendation

| Aspect | Finding |
| --- | --- |
| **Recommended Model for v2** | **Positive-only Helpful Upvote (`+1` toggle, no public `-1` downvote)** stored in the existing polymorphic `vote` table (`targetType = "courseMaterial"`, `value = 1`), surfaced as a **"Helpful"** count (e.g., `12 found this helpful` / `Helpful (12)`), and paired with `Course Material` **views**, **download counts**, and **Bookmarks** as complementary quality signals. |
| **Why Not Public `-1` Downvotes on `Course Material`s** | Unlike Q&A `Answer`s (where multiple competing answers exist and `-1` helps sink factually wrong advice), `Course Material`s are scarce, high-effort standalone student uploads (up to 50 MB). Empirical CSCW/ICWSM/CHI studies show negative feedback degrades contributor output quality and triggers retaliatory negativity, while v2 has **no reputation gate**, **no comment thread on `Course Material`s** to explain *why* a file was downvoted, and **no moderation/reporting queue** (out of scope in map #130). |
| **Why Not `Like`, `Reaction`, or `Rating`** | `GLOSSARY.md` explicitly puts `Like, reaction, rating` under `_Avoid_` for `Vote`, and `scripts/check-glossary.ts` fails CI/pre-commit on `reaction(s)` and `rating(s)`. Calling the control **Helpful** (or **Helpful Vote**) aligns with canonical domain language and passes `pnpm check-glossary`. |
| **Codebase Compatibility** | `apps/api/src/db/schema/vote.ts` (`vote` table) and `apps/api/src/lib/queries.ts` (`studentVoteProjection` already lists `"courseMaterial"` in its union) require **no new feedback join table**—only a `voteScore` (or `helpfulCount`) column on `course_material`, adding `"courseMaterial"` to `voteTargetTypeSchema` and `TARGET_CONFIG`, and rejecting `value: -1` for `courseMaterial` in `voting.cast()`. |

---

## 2. Primary-Source Platform Patterns

### 2.1 Academic Study-Material Platforms

| Platform | Document Feedback Pattern | How It Works (Primary Source) |
| --- | --- | --- |
| **StuDocu** | **Binary Helpful / Unhelpful rating surfaced as a positive percentage + count** | StuDocu's Help Center documents a `"Was this document helpful?"` thumbs-up / thumbs-down prompt on document pages, aggregated into a positive helpfulness percentage (`thumbs_up / total_ratings * 100`) and thumbs-up count to help students identify high-yield notes in a course. Quality screening (low-res scans, wrong files) is additionally handled by automated/review upload checks for Premium rewards ([StuDocu Help Center — How does Studocu work](https://help.studocu.com/hc/en-us/articles/22161564409746-How-does-Studocu-work), [help.studocu.com](https://help.studocu.com/hc/en-us) — *note: direct `curl` returned HTTP 403 bot protection; verified via search index of official Help Center*). |
| **Course Hero** | **Upload quality gating for documents; `Helpful` / `Unhelpful` for Q&A & solutions** | Course Hero relies on automated + review quality/originality/duplicate gating on uploaded library documents (awarding unlocks only for approved, non-duplicate materials), while reserving explicit `"helpful"` / `"unhelpful"` feedback buttons for tutor answers and textbook solutions ([Course Hero Support — Tutor answer feedback](https://support.coursehero.com/hc/en-us/articles/201390690-What-if-the-answer-my-tutor-provides-is-incorrect), [support.coursehero.com](https://support.coursehero.com/hc/en-us) — *note: direct `curl` returned HTTP 403; verified via search index of official Support Center*). |

**Takeaway for Gibiverse:** Neither major study-material platform exposes raw net negative scores (`-3`) on student-uploaded documents. Both rely either on upload moderation/gating or on positive-framed helpfulness indicators, reserving explicit negative ratings primarily for paid/tutor Q&A accountability or private quality signals.

### 2.2 Q&A, Knowledge-Base, and Community Platforms

| Platform | Feedback Pattern | Primary-Source Design Rationale |
| --- | --- | --- |
| **Stack Overflow** (Bidirectional Votes + Reactions + Free Votes) | **`+1 / -1` on Q&A, gated & penalized; positive-only "Thanks" experiment; "Free votes" for newcomers** | In [*The Value of Downvoting, or, How Hacker News Gets It Wrong*](https://stackoverflow.blog/2009/03/09/the-value-of-downvoting-or-how-hacker-news-gets-it-wrong/), Jeff Atwood argues upvote-only systems lose *"half the potential information"* because `0` conflates mediocre/unseen with incorrect. Crucially, Atwood also warns that *"getting downvoted isn't anyone's idea of a good time"* and sends *"We disapprove. You spent your valuable time, but we don't care"*—which is why Stack Overflow gates downvotes at **125 reputation** (vs. **15** for upvotes) and charges answer downvoters `-1` rep. Later, Stack Overflow tested a reputation-free positive-only **"Saying thanks"** reaction because 1 in 6 answer comments were gratitude notes and new users lacked voting privileges ([*Saying thanks: testing a new Reactions feature*](https://stackoverflow.blog/2020/06/17/saying-thanks-testing-a-new-reactions-feature/)), and rolled out **"Free votes"** so low-rep users can participate in curation without affecting author reputation ([*What's new at Stack Overflow: November 2025*](https://stackoverflow.blog/2025/11/03/what-s-new-at-stack-overflow-november-2025/)). |
| **GitHub Discussions & Issues** | **Upvote-only on Discussions/Answers; emoji Reactions on Issues/PRs** | GitHub Discussions uses an **upvote-only** arrow on discussions and top-level comments to surface priority ideas and answers (plus "Mark as answer" in Q&A categories), with **no downvote arrow** ([About discussions](https://docs.github.com/en/discussions/collaborating-with-your-community-using-discussions/about-discussions), [Participating in a discussion](https://docs.github.com/en/discussions/collaborating-with-your-community-using-discussions/participating-in-a-discussion), [Managing categories for discussions](https://docs.github.com/en/discussions/managing-discussions-for-your-community/managing-categories-for-discussions)). GitHub's Reactions API supports `+1` (👍), `-1` (👎), `laugh`, `confused`, `heart`, `hooray`, `rocket`, and `eyes` as sentiment reactions rather than net-score ranking ([REST API — Reactions](https://docs.github.com/en/rest/reactions/reactions)). |
| **Discourse** | **Strict separation: Likes/Reactions vs. Topic Voting vs. Post Voting** | Discourse separates three mechanisms in core: (1) **Likes / Reactions** for positive endorsement and low-friction appreciation ([Discourse Reactions](https://meta.discourse.org/t/discourse-reactions/183261)); (2) **Topic Voting** (scarce, upvote-only votes for Ideas/Feature Requests, which automatically disables standard Likes to prevent conflating appreciation with prioritization: [Discourse Topic Voting](https://meta.discourse.org/t/discourse-topic-voting/40121)); and (3) **Post Voting** for Stack Overflow-style Q&A answer ranking ([Discourse Post Voting](https://meta.discourse.org/t/discourse-post-voting/227808)). |
| **YouTube** | **Private dislike count; public positive count only** | In November 2021, YouTube kept the dislike button for private creator metrics (YouTube Studio) and recommendation tuning, while hiding the public dislike count after controlled experiments showed public dislike counters triggered coordinated dislike attacks that disproportionately harmed **smaller and newer creators** ([*An update to dislikes on YouTube*](https://blog.youtube/news-and-events/update-to-youtube/)). |

---

## 3. UX, Behavioral, and Incentive Trade-Offs

### 3.1 What Empirical Research Shows About Negative vs. Positive Feedback

1. **Negative feedback harms subsequent quality and spreads hostility; silence drives churn (ICWSM 2014):**
   In [*How Community Feedback Shapes User Behavior*](https://arxiv.org/abs/1405.1429) (Cheng, Danescu-Niculescu-Mizil, & Leskovec, ICWSM 2014, arXiv:1405.1429), studying four large online communities, authors who received negative feedback did not stop posting—instead, their **subsequent contributions were of significantly lower quality** and they became **more likely to evaluate fellow users negatively**, propagating hostility through the network. Conversely, **receiving no feedback at all** was the strongest predictor of user abandonment.
2. **Evaluative negative feedback depresses newcomer motivation (CHI 2013):**
   In [*Effects of peer feedback on contribution: a field experiment in Wikipedia*](https://dl.acm.org/doi/10.1145/2470654.2481311) (Zhu, Zhang, He, Kraut, & Kittur, CHI 2013, DOI: `10.1145/2470654.2481311`), a randomized field experiment grounded in Feedback Intervention Theory demonstrated causal trade-offs across positive, negative, directive, and social feedback: purely evaluative negative feedback reduces general motivation—especially among newcomers—whereas positive and directive feedback sustain ongoing participation.
3. **Positive herding vs. corrective behavior under social influence bias (*Science* 2013):**
   In [*Social Influence Bias: A Randomized Experiment*](https://doi.org/10.1126/science.1240466) (Muchnik, Aral, & Taylor, *Science* 341(6146), pp. 647–651, 2013; PMID [23929980](https://pubmed.ncbi.nlm.nih.gov/23929980/)), randomly adding a single initial upvote increased subsequent positive rating probability by **32%** and boosted final scores by **25%** on average, whereas an artificial initial downvote triggered user "correction behavior" that largely neutralized the negative manipulation.

### 3.2 Why `Course Material`s Differ Fundamentally from `Question`s and `Answer`s in Gibiverse

| Dimension | `Question` / `Answer` (Existing `+1 / -1` `Vote`) | `Course Material` (Uploaded Study File) |
| --- | --- | --- |
| **Competition model** | Multiple `Answer`s compete on the same `Question`. Downvoting a factually wrong `Answer` pushes the right `Answer` up. | Each `Course Material` is a standalone artifact (past exam, lecture notes, slides, lab). There is no thread of competing alternatives on the detail page. |
| **Contribution cost** | Low-to-moderate (typing text). | High (scanning, exporting, formatting, and uploading up to 50 MB PDFs/DOCX/PPTX under ADR 0005 metadata). |
| **Constructive explanation channel** | Peers can post a competing `Answer` explaining why an approach is wrong. | **v2 has no comments/replies on `Course Material`s** (explicitly Out of Scope in map #130). A downvote is silent, unexplained disapproval. |
| **Abuse / drive-by protection** | Gibiverse has no reputation threshold (any authenticated `Student` can vote). | Same zero-threshold auth (`requireAuth`) plus **no moderation/flagging queue in v2** (map #130). An uploader whose notes get `-1` from a peer has zero recourse or context. |
| **Risk of bad content** | Misleading or wrong technical answers in a Q&A thread. | Blurry scan, incomplete PDF, wrong `Course` or `Academic Period`, or empty file. |

### 3.3 Interaction with `views`, `downloadCount`, and `Bookmarks` (Map #130 Pillar 4)

Because v2 Pillar 4 combines **views**, **download counts**, **Bookmarks**, and a **feedback model**, the signals complement each other cleanly along the funnel:

| Signal | Stage of Student Funnel | What It Measures | Blind Spot |
| --- | --- | --- | --- |
| **Views** | Discovery / Click | Curiosity or title/course match | High noise; clickbait titles inflate views; does not verify file usefulness. |
| **Download count** | Pre-study Intent | Student committed to saving/printing the file | **Ex-ante only**—happens *before* reading; a corrupt or blurry scan still increments downloads. |
| **Bookmarks** | Ongoing Utility | Student wants fast repeat access (e.g., exam revision) | Private personal organization tool unless aggregated (`bookmarkCount`); omits one-off useful files (e.g., single lab sheet). |
| **Helpful Vote (`+1`)** | **Ex-post Quality** | **Student inspected/used the file and confirms it was actually helpful** | Needs low friction so `0`-vote silence does not starve uploaders; cannot by itself delete broken/spam files without a report flow. |

**Key UX insight:** Combining **ex-ante** (`views`, `downloads`) + **ex-post positive** (`Helpful` `+1` count + `Bookmarks`) gives Students strong positive quality ranking (e.g., sorting or surfacing well-used, helpful materials) without exposing uploaders to public negative scores (`-2`) when there is no comment or moderation system.

---

## 4. Codebase & `GLOSSARY.md` Compatibility Analysis

Inspection of the current repository shows how each candidate model maps onto existing schemas, validation, modules, and glossary checks:

### 4.1 Current Codebase Grounding

- **`apps/api/src/db/schema/vote.ts`**:
  - Defines `vote` table (`id`, `userId`, `targetType: text`, `targetId: text`, `value: integer`, `createdAt`, `updatedAt`) with `unique("vote_user_target_unique").on(table.userId, table.targetType, table.targetId)`.
  - `targetType` is `text` (not a PostgreSQL enum), so `"courseMaterial"` already fits without altering `vote`'s structure or unique constraint.
- **`apps/api/src/lib/queries.ts` (`studentVoteProjection`)**:
  - Lines 26–49 already declare `targetType: "question" | "answer" | "courseMaterial"`, anticipating `Course Material` votes in the shared query projection helper.
- **`packages/shared/src/validation/vote.ts` & `packages/shared/src/utils/vote.ts`**:
  - `voteTargetTypeSchema` is currently `z.enum(["question", "answer"])`.
  - `voteValueSchema` is `z.union([z.literal(1), z.literal(-1)])`.
  - `calculateVoteTransition(currentVote, incomingVote)` handles `null -> 1` (`scoreDelta: +1`) and `1 -> 1` (`nextVote: null, scoreDelta: -1`) identically whether `-1` is allowed or disallowed for a target type.
- **`apps/api/src/modules/voting/index.ts` & `docs/adr/0004-concurrent-vote-serialization.md`**:
  - `TARGET_CONFIG` maps `targetType` to `{ table, notFoundMessage }` (`question` and `answer`), locks the target row and `vote` row `.for("update")` inside `db.transaction()`, and atomically updates `config.table.voteScore` via `sql\`${config.table.voteScore} + ${scoreDelta}\``.
  - `apps/api/src/db/schema/course-material.ts` (`courseMaterial`) currently has **no** `voteScore` (or `helpfulCount`) column.
- **`apps/web/components/vote-controls.tsx`**:
  - Bidirectional up/down chevron UI for `Question` and `Answer` (`QuestionCard`, `QuestionDiscussion`). A `Course Material` helpful button on `/course-materials/[id]` (`apps/web/app/course-materials/[id]/page.tsx`) should be a single positive toggle button (e.g., `Helpful · 12`) rather than up/down chevrons if upvote-only is chosen.
- **`GLOSSARY.md` & `scripts/check-glossary.ts`**:
  - `GLOSSARY.md:59-61`: `**Vote**: An upvote (+1) or downvote (−1) cast by a student on a question or answer. One vote per student per target, togglable. _Avoid_: Like, reaction, rating`
  - `scripts/check-glossary.ts:116-118`: bans `reaction(s)` and `rating(s)` in `apps/web/{app,components,lib,hooks}`, `apps/api/src/{routes,modules}`, and `packages/shared/src`. (`"like"` is in `GLOSSARY.md` `_Avoid_`, though omitted from regex checks because of `ilike` / English collisions; `"helpful"` is **not** banned anywhere.)

---

## 5. Candidate Options Comparison

| Option | UX & Incentives | Schema & API Impact | `GLOSSARY.md` Impact | Verdict |
| --- | --- | --- | --- | --- |
| **Option A: Upvote-Only Helpful `Vote` (`+1` toggle, no `-1`)** | Rewards student uploaders (prevents silence churn without negative retaliation/discouragement); clear `Helpful` label; pairs naturally with `views`, `downloads`, and `Bookmarks`. Cannot downvote blurry/wrong scans (mitigated in v3 via report/moderation or future private signal). | Reuses `vote` table + ADR 0004 serialization + `studentVoteProjection("courseMaterial")`. Add `voteScore` (or `helpfulCount`) on `course_material`, extend `voteTargetTypeSchema` with `"courseMaterial"`, reject `value === -1` for `"courseMaterial"` in `voting.cast()` (`400`), and render a single `HelpfulButton` on `Course Material` detail/cards. | **Clean.** Extend **Vote** definition in `GLOSSARY.md` to state `+1 / -1` on `Question`/`Answer` and upvote-only (`+1`, labeled *Helpful*) on `Course Material`. No `_Avoid_` term (`Like`, `Reaction`, `Rating`) introduced. | **Recommended for v2** |
| **Option B: Bidirectional `+1 / -1` `Vote` (same as Q&A)** | Maximum code reuse (`VoteControls` works as-is) and allows `-1` on broken/wrong scans. **High risk:** public negative scores (`-1`, `-3`) discourage early uploaders in a platform with no reputation gate, no `Course Material` comments to explain *why*, and no moderation queue. | Reuses `vote` table, `VoteControls`, and `calculateVoteTransition` unchanged; just add `voteScore` on `course_material` and add `courseMaterial` to `voteTargetTypeSchema` + `TARGET_CONFIG`. | **Cleanest glossary match** (zero terminology change beyond adding `Course Material` as a Vote target). | **Not recommended** without comments or rep-gating |
| **Option C: Bidirectional storage (`+1 / -1`) with private `-1` (YouTube-style)** | Preserves uploader morale publicly (shows only positive `helpfulCount`) while collecting `-1` ("Not helpful") privately for uploader feedback or future ranking/flagging. Adds UX ambiguity ("what does clicking Not helpful do if the public count stays 5?") and needs a clear privacy contract when v2 has no moderation queue. | Needs separate `helpfulCount` and `unhelpfulCount` columns (or `COUNT` aggregation) on `course_material` instead of a single `voteScore` delta, plus separate UI copy (`Helpful` / `Not helpful`). | Needs careful `GLOSSARY.md` update if `Not helpful` diverges from `Vote` semantics. | **Viable v3 upgrade** on top of Option A |

---

## 6. Concrete Recommendation for Gibiverse v2 (Map #130)

Adopt **Option A — Upvote-only Helpful `Vote` (`+1` toggle)** for `Course Material`s:

1. **Product rule:** Any authenticated `Student` can toggle a `+1` **Helpful** vote on a `Course Material` (one per `Student` per `Course Material`, togglable off). Public UI displays the positive count (e.g., `Helpful · 12`) alongside `views`, `downloads`, and `Bookmark` action—**never** `Like`, `Reaction`, or `Rating`.
2. **Domain model (`GLOSSARY.md`):** Update **Vote** to clarify that `Vote` is bidirectional (`+1` / `-1`) on `Question`s and `Answer`s, and upvote-only (`+1`, surfaced as *Helpful*) on `Course Material`s.
3. **Database & API (`vote` table + ADR 0004):**
   - Keep `apps/api/src/db/schema/vote.ts` unchanged (`unique("vote_user_target_unique")` on `(userId, targetType, targetId)`).
   - Add `voteScore: integer("vote_score").default(0).notNull()` (or `helpfulCount`, keeping `voteScore` consistent across `TARGET_CONFIG`) to `apps/api/src/db/schema/course-material.ts`.
   - Extend `voteTargetTypeSchema` (`packages/shared/src/validation/vote.ts`) to `z.enum(["question", "answer", "courseMaterial"])`—matching the `"courseMaterial"` literal already present in `apps/api/src/lib/queries.ts` (`studentVoteProjection`).
   - Add `courseMaterial` to `TARGET_CONFIG` in `apps/api/src/modules/voting/index.ts`, and guard `if (targetType === "courseMaterial" && value === -1) return err("validation", "Downvotes are not supported on course materials")` inside `voting.cast()` (or via Zod `superRefine` on `castVoteSchema`).
4. **Upgrade path to v3:** Because the underlying `vote` row stores `value = 1`, Gibiverse can later add private `-1` signals (Option C) or a dedicated content-reporting workflow without migrating existing `+1` votes.

---

## 7. Sources

- **Gibiverse Codebase & Docs:** `GLOSSARY.md`, `scripts/check-glossary.ts`, `docs/project-overview.md`, `docs/architecture.md`, `docs/adr/0004-concurrent-vote-serialization.md`, `apps/api/src/db/schema/vote.ts`, `apps/api/src/db/schema/course-material.ts`, `apps/api/src/db/schema/question.ts`, `apps/api/src/modules/voting/index.ts`, `apps/api/src/lib/queries.ts`, `packages/shared/src/validation/vote.ts`, `packages/shared/src/utils/vote.ts`, `apps/web/components/vote-controls.tsx`, `apps/web/app/course-materials/[id]/page.tsx`.
- **StuDocu Help Center:** [How does Studocu work](https://help.studocu.com/hc/en-us/articles/22161564409746-How-does-Studocu-work) & [Studocu Help Center](https://help.studocu.com/hc/en-us) (accessed via search index; HTTP 403 to direct automated fetch).
- **Course Hero Support:** [What if the answer my tutor provides is incorrect](https://support.coursehero.com/hc/en-us/articles/201390690-What-if-the-answer-my-tutor-provides-is-incorrect) & [Course Hero Support](https://support.coursehero.com/hc/en-us) (accessed via search index; HTTP 403 to direct automated fetch).
- **Stack Overflow Blog (Primary):**
  - Jeff Atwood, [*The Value of Downvoting, or, How Hacker News Gets It Wrong*](https://stackoverflow.blog/2009/03/09/the-value-of-downvoting-or-how-hacker-news-gets-it-wrong/) (March 9, 2009).
  - Lisa Park, [*Saying thanks: testing a new Reactions feature*](https://stackoverflow.blog/2020/06/17/saying-thanks-testing-a-new-reactions-feature/) (June 17, 2020).
  - Stack Overflow, [*What's new at Stack Overflow: November 2025*](https://stackoverflow.blog/2025/11/03/what-s-new-at-stack-overflow-november-2025/) (November 3, 2025).
- **GitHub Docs (Primary):**
  - [*About discussions*](https://docs.github.com/en/discussions/collaborating-with-your-community-using-discussions/about-discussions)
  - [*Participating in a discussion*](https://docs.github.com/en/discussions/collaborating-with-your-community-using-discussions/participating-in-a-discussion)
  - [*Managing categories for discussions*](https://docs.github.com/en/discussions/managing-discussions-for-your-community/managing-categories-for-discussions)
  - [*REST API documentation for reactions*](https://docs.github.com/en/rest/reactions/reactions)
- **Discourse Meta Official Plugin Docs (Primary):**
  - [*Discourse Reactions*](https://meta.discourse.org/t/discourse-reactions/183261)
  - [*Discourse Topic Voting*](https://meta.discourse.org/t/discourse-topic-voting/40121)
  - [*Discourse Post Voting*](https://meta.discourse.org/t/discourse-post-voting/227808)
- **YouTube Official Blog (Primary):**
  - The YouTube Team, [*An update to dislikes on YouTube*](https://blog.youtube/news-and-events/update-to-youtube/) (November 10, 2021).
- **Peer-Reviewed Academic Research (Primary):**
  - Justin Cheng, Cristian Danescu-Niculescu-Mizil, & Jure Leskovec, [*How Community Feedback Shapes User Behavior*](https://arxiv.org/abs/1405.1429) (ICWSM 2014, arXiv:1405.1429).
  - Haiyi Zhu, Amy Zhang, Jiping He, Robert E. Kraut, & Aniket Kittur, [*Effects of peer feedback on contribution: a field experiment in Wikipedia*](https://dl.acm.org/doi/10.1145/2470654.2481311) (ACM CHI 2013, pp. 2253–2262, DOI: `10.1145/2470654.2481311`).
  - Lev Muchnik, Sinan Aral, & Sean J. Taylor, [*Social Influence Bias: A Randomized Experiment*](https://doi.org/10.1126/science.1240466) (*Science* 341(6146), pp. 647–651, 2013; PubMed [23929980](https://pubmed.ncbi.nlm.nih.gov/23929980/)).
