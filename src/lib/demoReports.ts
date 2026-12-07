import type { AnalysisTone, RelationshipContext } from '../types/chat';

export const DEMO_ONE_ON_ONE_SOURCE_NAME = 'Demo_1on1_Hinglish.txt';
export const DEMO_GROUP_SOURCE_NAME = 'Demo_Group_Hinglish.txt';

function buildOneOnOneBalancedReport(relationshipContext: RelationshipContext): string {
  return `## 1. Executive Verdict & Bond Health Score
- **Bond Health Score: 52 / 100** — *Anxious Pursuit vs. Avoidant Ambiguity*
- **Selected Lens:** ${relationshipContext}

Across 135 messages over 128 days (\`2026-01-12\` to \`2026-05-19\`), this conversation follows a clean three-act emotional curve: **warm mutual excitement in January**, **growing scheduling friction and defensiveness from February to early April**, and **honest de-escalation into polite closure by May**. What kept the bond strained was never a lack of warmth—it was a persistent structural asymmetry in initiation, responsiveness, and readiness for commitment.

## 2. Effort, Investment, Leverage & Phase Shifts
| Metric | Aarav | Meera | What It Signals |
| :--- | :---: | :---: | :--- |
| Message Share | 57% (77 msgs) | 43% (58 msgs) | Aarav sustains the channel |
| Conversation Initiations (>6h) | **72.1% (31)** | **27.9% (12)** | Aarav restarts nearly 3 of every 4 threads |
| Median Reply Latency | **2m** | **2h 30m (150m)** | Extreme asymmetry in urgency |
| Question Ratio | 46.8% (36 Qs) | 20.0% (11 Qs) | Aarav asks over 2x as many questions |
| Bursts (3+ consecutive msgs) | 6 (max 4) | 0 | Anxiety shows as double/triple texting |
| Conversation Killers | 19 | 24 | Meera ends threads before long silences more often |

- **Phase 1 — Baseline Warmth (Jan 2026):** 26 messages with an overall median reply of **2m** (Meera's avg reply was **2.3m**). Both initiated affectionate check-ins: \`[2026-01-12 21:19] Meera: "Same yaar! Tumhare saath time ka pata hi nahi chalta. Let me know when you reach home too"\`.
- **Phase 2 — Leverage Shift & Drift (Feb–Mar 2026):** Volume peaked in Feb (45 msgs), while Meera's median reply jumped from **2m** (Jan) to **170m** (Feb) and **252m** (Mar). Aarav stayed constant at a **2m** median throughout every single month, giving Meera full control over pacing and meetup confirmations.
- **Phase 3 — Cooling & Closure (Apr–May 2026):** Activity dropped to 19 msgs in Apr and 16 in May (overall median **83.5m**), ending with supportive distance once clarity finally arrived.

## 3. Participant Profiles, Attachment Loops & Unspoken Subtext
- **Aarav (Anxious-Preoccupied Leaning):** Shows high hyper-vigilance when plans feel ambiguous. When Meera leaves plans vague, Aarav responds with rapid follow-ups and 3–4 message bursts (e.g., \`[2026-02-07 21:10] Aarav: "Hey, koi update Sunday ka?"\` → \`21:15 "Hello?"\` → \`21:18 "Meera?"\`). His core emotional driver is certainty; silence makes him feel replaceable (\`[2026-02-26 21:45] Aarav: "Kabhi lagta hai we're dating, kabhi lagta hai I'm just an option"\`).
- **Meera (Dismissive-Avoidant Under Pressure):** Capable of deep warmth when stakes feel low (\`[2026-01-25 01:22] Meera: "Thank you for always being my safe space"\`), yet retreats behind vague Hinglish buffers (\`"dekhte hain"\`, \`"busy thi"\`) and delayed replies once expectations rise (\`[2026-02-27 01:15] Meera: "Aarav abhi main career pe focus kar rahi hu, labels se pressure feel hota hai"\`).
- **Action → Reaction Loop:**
  1. **Vagueness / Last-Minute Cancellation:** \`[2026-02-14 17:40] Meera: "Yaar cousin aaya hai Pune se achanak, shayad late ho jau. Sorry!"\`
  2. **Aarav Protest Burst → Meera Defensiveness:** \`[2026-02-14 19:30] Meera: "Whatever Aarav, har cheez ko drama mat banao."\`
  3. **Aarav Self-Blame Capitulation:** \`[2026-02-14 19:36] Aarav: "Fine. Sorry agar zyada bol diya. Talk when you're free."\` followed by **5d 0h 44m** of silence, which Aarav himself breaks again.

## 4. Toxicity, Red Flags & Gottman Four Horsemen Audit
- **Defensiveness (Present — High):** Both turn defensive during hurt moments, especially when accountability is requested: \`[2026-03-08 18:10] Meera: "Chup kar yaar, stop guilt-tripping me every single weekend"\` and \`[2026-04-04 01:43] Meera: "Jab main busy hoti hu toh tum insecure ho jate ho, it's exhausting"\`.
- **Criticism / Escalation (Present — Moderate):** Aarav's built-up frustration surfaces as absolute statements (\`"Har baar last minute kuch na kuch aa jata hai"\`, \`"Always main hi initiate karta hu"\`) after patiently holding back.
- **Stonewalling & Withdrawal Cycles (Present):** Three major silences follow conflict or unconfirmed plans: **5d 2h 5m** after \`"Dekh ke batati hu"\`, **9d 3h 23m** after Meera deleted a message on \`2026-03-08 18:17\`, and the longest pause of **12d 19h 2m** initiated by \`[2026-04-04 01:48] Meera: "Let's take space for a few days."\`.
- **Contempt (Low / Absent):** Neither resorts to sustained mockery or name-calling, though \`"chup kar"\` / \`"bakwas mat kar"\` on Mar 8 marked the sharpest disrespect spike.
- **Intermittent Reinforcement:** Periodic warmth returns right after distance (\`[2026-04-17 17:45] Meera: "I miss talking to you sometimes, not gonna lie"\`), keeping Aarav emotionally hooked without changing commitment levels.

## 5. Green Flags, Warmth & Conflict-Repair Anatomy
- **Genuine Care & Respectful Moments:** Both notice small life details (\`[2026-01-13 08:46] Aarav: "lunch skip mat karna aaj"\`) and celebrate career milestones warmly even after stepping back (\`[2026-05-19 09:10] Meera: "Amazing news, congrats Aarav! Wish you the very best!"\`).
- **Apology-to-Conflict Pattern:** Meera logs **9 apologies / 7 conflict hits** vs. Aarav's **4 apologies / 2 conflict hits**. Early repairs showed real insight (\`[2026-02-19 23:10] Meera: "Sorry last week thoda rude ho gayi thi"\`; \`[2026-03-18 22:40] Meera: "Thanks for listening patiently aaj"\`), yet behavior around follow-through never shifted until the honest boundary on \`2026-05-11 00:45\`.

## 6. Unfiltered Reality Check & Actionable Scripts
Within **${relationshipContext}**, the core truth is simple: **chemistry in January created hope, but mismatched availability and unspoken expectations turned March–April into an exhausting pursue-withdraw loop.** Meera was honest on \`2026-05-11\` (\`"relationship ke liye ready nahi hu"\`), and Aarav's healthiest move was accepting closure instead of continuing to over-function.

- **Stop Equating Fast Replies With Reciprocal Commitment:** Notice when your median reply stays at **2m** while theirs sits at **150m**—match investment rather than rescuing every silence.
- **Treat \`"Dekhte hain"\` as a Soft No:** Don't keep weekends open waiting for vague confirmation; hold your own schedule firmly.
- **Don't Apologize Just to End Discomfort:** Calling yourself wrong immediately after expressing valid hurt teaches the other person your boundaries aren't real.
- **Keep Future Boundaries Clean:** If moving on (\`2026-05-18\` Bangalore offer), avoid sliding back into late-night emotional check-ins (\`17.2%\` night activity) unless intentions genuinely change.

**Suggested Boundary Prompts:**
1. *When vague scheduling repeats:* **"Tell me clearly by Thursday evening if you're free—otherwise I'll go ahead with my other plans, no hard feelings."**
2. *When warmth returns without clarity:* **"I appreciate the warmth, par mixed space keeps resetting things for me. Reach out only if you're actually ready to invest."**`;
}

function buildOneOnOneBrutalReport(relationshipContext: RelationshipContext): string {
  return `## 1. Executive Verdict & Bond Health Score
- **Bond Health Score: 44 / 100** — *One-Sided Over-Functioning Meets Polite Breadcrumbing*
- **Selected Lens:** ${relationshipContext}

Stop romanticizing January. This 135-message log shows a textbook dynamic: **Aarav treats this like a priority while Meera treats it like a backup comfort zone whenever stress clears.** By May, Aarav didn't lose someone ready for him—he spent four months negotiating for basic consistency someone simply wasn't willing to give.

## 2. Effort, Investment, Leverage & Phase Shifts
- **72.1% vs. 27.9% Initiations:** Out of **43** conversation restarts after 6+ hour gaps, Aarav initiated **31 times** and broke **every single one of the top 5 longest silences** (including **12d 19h 2m** and **9d 3h 23m**). Meera never once broke a top silence first.
- **2m vs. 150m Median Reply Gap:** Aarav replied in a **2-minute median** across *every single month* from Jan to May. Meanwhile Meera's median went **2m (Jan) → 170m (Feb) → 252m / 4+ hours (Mar) → 195m (Apr) → 179m (May)**.
- **46.8% vs. 20.0% Question Ratio + 6 Bursts vs. 0:** Aarav asked **36 questions** doing conversational CPR while Meera offered short answers (\`[2026-03-22 19:45] Meera: "Haan"\`), canceled Valentine's plans 80 minutes before 7 pm, and posted on Instagram stories before replying 5+ hours later on \`2026-03-08\`.

## 3. Participant Profiles, Attachment Loops & Unspoken Subtext
- **Aarav — Disguising Self-Abandonment as Patience:** Every time Aarav called out genuine disrespect (\`[2026-02-14 17:42]\` cancellation, \`[2026-03-08 16:52]\` ignored texts), Meera pushed back—and **Aarav immediately folded and apologized** (\`[2026-02-14 19:36] "Fine. Sorry agar zyada bol diya"\`). Wait 5 days, check in politely, get breadcrumbed, repeat.
- **Meera — Weaponized Busyness & Label-Phobia:** Look at the translation of Meera's subtext:
  - \`"Labels se pressure feel hota hai"\` (\`2026-02-27 01:15\`) = *"I want the ego-boost and emotional safety of you liking me without giving you reliability."*
  - \`"Tum insecure ho jate ho, it's exhausting"\` (\`2026-04-04 01:43\`) = classic **DARVO-lite deflection**: ignoring someone for 4 days after promising \`"aaj sham ko dekhte hain"\` (\`2026-03-30\`), then labeling their reaction *"insecurity."*

## 4. Toxicity, Red Flags & Gottman Four Horsemen Audit
- **Performative Apologies + Zero Behavioral Change:** Meera has **9 apology hits** (her #1 meaningful word is literally \`sorry\` — 7 times!), yet she kept repeating the exact cancellation/silence pattern in Feb, Mar, and Apr. Apologies without behavior shift are just reset buttons.
- **Defensiveness & Verbal Shut-Downs:** \`[2026-03-08 18:10] Meera: "Chup kar yaar, stop guilt-tripping me"\` → \`18:12 "Bakwas mat kar, maine kaha na sorry, ab kya jaan loge?"\` → followed by deleting her next message (\`18:17\`) and vanishing for **9+ days**.
- **Intermittent Reinforcement:** After **12d 19h 2m** of silence, \`[2026-04-17 17:45] Meera: "I miss talking to you sometimes, not gonna lie"\` pulled Aarav right back in—only for her to drop the honest bomb 24 days later (\`[2026-05-11 00:45]\`).

## 5. Green Flags, Warmth & Conflict-Repair Anatomy
- **Real Warmth Exists, Which Is Why It Hurts:** January wasn't fake (\`[2026-01-13 08:48]\`, \`[2026-01-25 01:22]\`), and both ended respectfully on \`2026-05-11\` and \`2026-05-19\`.
- **The Catch:** Warmth when convenient isn't compatibility. Repair here meant **waiting out silence until Aarav came back calmer**, not Meera proactively fixing communication.

## 6. Unfiltered Reality Check & Actionable Scripts
For **${relationshipContext}**, the brutal reality is this: **you don't need 4 months to recognize someone doesn't want to prioritize you—February 14 and March 8 already answered your question.**

- **Rule 1:** Never triple-text someone who takes **3–4 hours** on average to answer simple plans. Silence *is* an answer.
- **Rule 2:** Never reward last-minute flakes + \`"chup kar / bakwas"\` hostility with an apology from *your* side 3 minutes later.
- **Rule 3:** Take the clean break seriously—don't mistake polite career congratulations (\`2026-05-19\`) for a re-invitation.

**Two Non-Negotiable Scripts:**
1. *Calling out repeat cancellations:* **"Plans keep getting pushed to 'dekhte hain' or canceled last minute. Let's pause making plans until you actually know your schedule."**
2. *Closing mixed signals permanently:* **"Thank you for being straight with me. Taking real space now so neither of us stays half-invested."**`;
}

function buildGroupBalancedReport(relationshipContext: RelationshipContext): string {
  return `## 1. Group Health Score & Climate Verdict
- **Group Health Score: 76 / 100** — *Warm, High-Banter Core With Recurring Decision Friction*
- **Selected Lens:** ${relationshipContext}

Across 121 messages over 128 days (\`2026-01-10\` to \`2026-05-16\`), this 5-member circle exhibits high warmth, shared humor, and genuine long-term resilience. Volume gradually tapered from **37 msgs (Jan)** to **28 (Feb)**, **23 (Mar)**, **21 (Apr)**, and **12 (May)**, with a brief **11d 11h 10m** freeze after April's planning clash—yet members repaired openly and adjusted behavior by the end.

## 2. Power Hierarchy & Member Psychological Profiles
| Member | Share | Initiations | Avg Words | Conflict / Apology | Core Group Role |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Zaid** | 28.9% (35) | 31.8% (7) | 9.5 | 2 / 6 | **The Driver & Night Owl** (28.6% night, 1.85 emojis/msg) |
| **Kabir** | 24.8% (30) | 36.4% (8) | 11.7 | 7 / 3 | **The Organizer & Dominator** (Paragraph Writer, 1 burst of 3) |
| **Ananya** | 23.1% (28) | 9.1% (2) | 10.7 | 1 / 0 | **The Mediator & Glue** (calms escalations, breaks silences) |
| **Riya** | 20.7% (25) | 18.2% (4) | 8.8 | 1 / 0 | **The Co-Planner Ally** (steadily backs Kabir's logistics) |
| **Dev** | 2.5% (3) | 4.5% (1) | 5.0 | 0 / 0 | **Silent Lurker** (**149.5m** median reply vs 2m for others) |

- **Kabir** carries logistical labor (flights, boarding passes, Splitwise, cricket invites), creating natural authority—and occasional rigidity (\`7\` conflict hits, \`3\` apologies).
- **Zaid** brings comedic relief (\`19\` 😂 emojis), late-night warmth, and blunt honesty—and owns mistakes quickly (\`6\` apologies).
- **Ananya** functions as emotional regulation (\`[2026-01-20 19:56]\`, \`[2026-02-18 21:25]\`, \`[2026-04-24 08:35]\`) and broke the longest group silence (\`2026-05-05\`).

## 3. Cliques, Pairwise Alliances & Asymmetric Attention
- **Strongest Mutual Channel — Zaid ↔ Ananya (28 mutual replies):** **60.7% (17/28)** of Ananya's direct replies go to Zaid, including empathetic 1:20 am check-ins (\`2026-01-16\`).
- **Central Friction/Banter Axis — Zaid ↔ Kabir (23 mutual replies):** High engagement (**44.4%** of Kabir's replies go to Zaid; **34.4%** of Zaid's to Kabir), blending roasting with direct accountability.
- **Executive Sub-Clique — Kabir ↔ Riya (18 mutual replies):** **58.3% (14/24)** of Riya's replies target Kabir. Multiple unilateral decisions (6k Anjuna villa, private Lonavala trip \`2026-01-24\`, jacket in car \`2026-03-22\`) visibly feed Zaid's perception of a 2-person inner bubble (\`[2026-02-05 21:35] Zaid: "Hum dono ka group DM bana diya kya isko"\`).
- **Periphery Signal — Dev:** Appears only 3 times, primarily getting scolded or excluded when busy (\`[2026-02-06 12:18] Kabir: "Predictable"\`), signaling low psychological safety to say no casually.

## 4. Conflict Mechanics, Passive-Aggression & Social Friction
- **Trigger Pattern:** Tension spikes exclusively around **unilateral planning & money/accountability**:
  - *Jan 20:* Kabir & Riya lock a 6k villa without a poll (\`[2026-01-20 19:58] Kabir: "Whatever, jisko aana hai pay kar do. Simple."\`).
  - *Feb 18:* Splitwise escalation (\`"har baar yahi bahana"\` vs \`"Shut up Kabir"\`) triggers **7 days** of dead air until **2026-02-25**.
  - *Apr 24:* Zaid confronts the clique dynamic at 2:10 am; Kabir & Riya reply defensively (\`Kabir avg reply jumped to 96m in Apr\`), followed by Zaid deleting a message and **11d 11h 10m** of silence.
- **Strength in Repair:** Unlike toxic groups that let resentments fester quietly, both Zaid and Kabir explicitly apologize after cooling down (\`2026-02-25\`, \`2026-05-05\`). Notably, Kabir adapts cleanly at the end: \`[2026-05-16 22:10] Kabir: "Summer trek karein June mein? Poll daal raha hu this time 😂"\`.

## 5. Cohesion Anchors, Blind Spots & Group Reset Playbook
In **${relationshipContext}**, genuine loyalty holds this squad together (birthday warmth on \`2026-04-15\`, celebrating Ananya's promotion on \`2026-03-10\`, genuine apologies).

- **Use Democratic Polls Before Locking Budgets:** Kabir & Riya should keep organizing logistics while posting 2–3 price tiers via group poll first.
- **Stop Roasting Low-Bandwidth Members Publicly:** Check in on **Dev** privately rather than framing work releases as flakiness (\`"Predictable"\`).
- **Keep Serious Feedback Out of 2 AM Threads:** Heavy meta-feedback (\`2026-04-24 02:10\`) lands far better over daytime coffee than late-night text blasts.
- **Don't Rely Only on Ananya to Break Silences:** Share peace-making initiative across everyone so the mediator doesn't burn out.`;
}

function buildGroupBrutalReport(relationshipContext: RelationshipContext): string {
  return `## 1. Group Health Score & Climate Verdict
- **Group Health Score: 67 / 100** — *Two-Person Control Bubble Masked By High-Energy Banter*
- **Selected Lens:** ${relationshipContext}

Behind the birthday hearts and Goa reels, this 121-message chat runs on an unspoken hierarchy: **Kabir and Riya make executive decisions in a private side-channel, drop a bill in the main group, and get defensive whenever anyone questions it.** It hasn't blown up only because Ananya acts as a human shock absorber and Zaid keeps apologizing even when his feedback is valid.

## 2. Power Hierarchy & Member Psychological Profiles
- **Kabir — Control Freak Disguised as "The Responsible One" (7 conflicts, 36.4% initiations):** Writes the longest directives (**11.7 words/msg**), drops urgent 3-message UPI bursts (\`2026-01-20\`), and weaponizes martyr energy the second he's challenged (\`[2026-02-18 21:27] "main hi galat hu"\`, \`[2026-04-24 08:38] "Next trip Zaid plan kar le"\`).
- **Riya — Quiet Enforcer (58.3% of replies go to Kabir):** Rarely disagrees with Kabir in public, echoes his spending frames (\`"saste wale sab shady lag rahe the"\`), and takes solo weekend trips with him while keeping the group half-informed.
- **Zaid — The Court Jester Who Actually Names the Elephant in the Room (28.9% share, 6 apologies):** Uses humor (\`1.85 emojis/msg\`) to soften real irritation about money and exclusion, then apologizes twice as much as Kabir (\`6\` vs \`3\`) to keep peace.
- **Ananya — Overworked Group Therapist (0 conflicts initiated, breaks #1 silence):** Steps in between every crossfire (\`Jan 20\`, \`Feb 18\`, \`Apr 24\`, \`May 5\`) so the boys don't wreck the friendship.
- **Dev — Ghosted Bystander (2.5% share, 149.5m median reply):** Shows up 3 times and gets snapped at twice (\`"Hamesha dekhta hu hi hota hai"\`, \`"Predictable"\`). Nobody even asks how his release went—no wonder he lurks.

## 3. Cliques, Pairwise Alliances & Asymmetric Attention
- **The Open Secret:** \`Kabir ↔ Riya\` (**58.3%** Riya-to-Kabir reply lock, private Lonavala trips, forgotten car jackets, co-picked 6k villas) functions like a couple/executive committee inside a friend group.
- **The Safety Valve:** \`Zaid ↔ Ananya\` (**28 mutual replies**, **60.7%** Ananya-to-Zaid) is where real emotional check-ins actually happen (\`2026-01-16 01:20\`).

## 4. Conflict Mechanics, Passive-Aggression & Social Friction
- **Guilt-Tripping Instead of Accountability:** Whenever Kabir gets criticized for unilateral plans (\`Jan 20\`, \`Apr 24\`) or aggressive Splitwise chasing (\`Feb 18\`), he jumps straight to either \`"Whatever"\` stonewalling or \`"Fine, you plan next time"\` martyrdom—which forced an **11d 11h 10m** freeze in April (\`Apr 24\` → \`May 5\`).
- **Passive-Aggressive Baiting:** Zaid's \`"Hum dono ka group DM bana diya kya 👀😂"\` and \`"roz kahan mil rahe hain 👀😂"\` aren't just jokes—they're sideways resentment wrapped in laughing emojis.

## 5. Cohesion Anchors, Blind Spots & Group Reset Playbook
Even in **${relationshipContext}**, genuine friendship survives because people own their ego after fights (\`Feb 25\`, \`May 5\`) and Kabir finally ran a poll on \`2026-05-16\`. Keep that growth real:

- **Stop Calling Dictatorship "Effort":** Taking initiative doesn't buy veto power over everyone else's budget. Every trip > ₹2,000 gets an open poll first.
- **Drop the Passive Emoji Jabs:** If something bothers you (like Zaid on \`Apr 24\`), say it directly over a call/coffee—not with \`👀😂\` digs or 2 am paragraphs.
- **Stop Shaming Quiet Members (Dev):** Either accept Dev's real work bandwidth gracefully or stop inviting guilt along with the invite.
- **Protect Ananya From Always Fixing Fights:** Kabir and Zaid should clear 1-on-1 friction directly instead of staging cold wars in the group until Ananya rescues the vibe.`;
}

export function getStaticDemoReport(
  sourceName: string,
  tone: AnalysisTone,
  relationshipContext: RelationshipContext
): string | null {
  if (sourceName === DEMO_ONE_ON_ONE_SOURCE_NAME) {
    return tone === 'brutal'
      ? buildOneOnOneBrutalReport(relationshipContext)
      : buildOneOnOneBalancedReport(relationshipContext);
  }
  if (sourceName === DEMO_GROUP_SOURCE_NAME) {
    return tone === 'brutal'
      ? buildGroupBrutalReport(relationshipContext)
      : buildGroupBalancedReport(relationshipContext);
  }
  return null;
}

export async function streamStaticReportText(
  fullMarkdown: string,
  options: {
    signal?: AbortSignal;
    onChunk: (partial: string) => void;
  }
): Promise<void> {
  const totalLen = fullMarkdown.length;
  const chunkCount = 14;
  const step = Math.max(1, Math.ceil(totalLen / chunkCount));

  for (let end = step; end < totalLen + step; end += step) {
    if (options.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    const clampedEnd = Math.min(totalLen, end);
    options.onChunk(fullMarkdown.slice(0, clampedEnd));
    if (clampedEnd >= totalLen) break;
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(resolve, 24);
      const onAbort = () => {
        clearTimeout(timer);
        reject(new DOMException('Aborted', 'AbortError'));
      };
      options.signal?.addEventListener('abort', onAbort, { once: true });
    });
  }
}
