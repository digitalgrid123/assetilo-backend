# AI chat — scenario verification guide

This document helps you confirm that **Assetilo** backend chat behavior aligns with the intended **8 personas**, **5 question primitives**, and **natural paraphrases** (users do not need to paste exact marketing copy).

## How classification works

1. **Entry point:** `ChatService.processQuestion` calls `EnhancedQuestionClassifier.classifyWithIntent(question)`.
2. **Output:**
   - **`QuestionPrimitive`:** `STATUS`, `ISSUES`, `PREDICTION`, `RECOMMENDATION`, `WHY` (root cause), plus `GREETING` / `WRITE_INTENT`.
   - **`QuestionType`:** routing bucket (`aggregate`, `comparison`, `site_query`, `specific_asset`, etc.).
   - **`userPersona` (optional):** one of `OPERATIONS_MANAGER`, `MAINTENANCE_MANAGER`, `ENGINEER_TECHNICIAN`, `FINANCE_MANAGER`, `COMPLIANCE_MANAGER`, `EXECUTIVE_LEADERSHIP`, `SITE_MANAGER`, `ASSET_DIRECTOR`.
3. **Mechanism:** phrase and keyword **regexes** (plus shared **site list** detection from `QuestionClassifier.isSiteQuery`). This is **not** semantic/embedding classification; paraphrases are covered by **expanding patterns** and by the **LLM system prompt** (`EnhancedPromptBuilder`), which tells the model to interpret varied wording.
4. **Asset names:** `EnhancedQuestionClassifier.extractAssetName` is tried first, then **`QuestionClassifier.extractAssetName`** for broader phrasing.

## Database-first + knowledge assist (OpenAI)

When **tenant data is missing** (no assets in scope, no matching asset/person/department, no site memberships, empty people rollup, etc.), the service still calls **OpenAI** with `knowledgeFallback: true`. The system prompt switches to **KNOWLEDGE ASSIST MODE**: the model must **disclaim** that live data is unavailable, avoid **inventing** your sites/asset tags/costs, and still give **useful** FM / asset-management guidance aligned with the **primitive** and **persona**. When data exists, answers stay **grounded in context** as before.

## Observability

With Nest **debug** logging enabled for `ChatService`, each question logs a line like:

`Enhanced Classification: Type=..., Primitive=..., Persona=..., Confidence=...`

Use this to confirm routing and persona hints without changing the API contract.

## API smoke test

All routes require JWT (`JwtAuthGuard`).

1. `POST /chat/sessions` — create a session (optionally with `siteId` for site-scoped chat, or omit for org/global context per your DTO rules).
2. `POST /chat/sessions/:sessionId/messages` — body: `{ "content": "<your question>", "siteId": <optional> }`.

Check that responses are coherent and grounded in your data layer (aggregate/person/asset paths differ by `QuestionType`).

## Five primitives — paraphrases to try

| Primitive | Intent | Example paraphrases (not exhaustive) |
|-----------|--------|--------------------------------------|
| **STATUS** | What’s happening? | “Where do we stand operationally?”, “Give me a snapshot”, “How are we running?” |
| **ISSUES** | What’s wrong? | “What’s slipping through the cracks?”, “Worst sites for downtime this week”, “Anything non-compliant?” |
| **PREDICTION** | What’s coming? | “What’s about to break?”, “Risks increasing anywhere?”, “Wear-out risk on kit” |
| **RECOMMENDATION** | What should I do? | “What should we tackle first company-wide?”, “Where can we cut spend?”, “Repair or replace?” |
| **WHY** | Why / root cause | “Why is that site always red?”, “What led to this pattern?”, “Root cause of repeat faults” |

## Eight personas — paraphrases to try

Questions **do not** need to match the samples below word-for-word; they should **share vocabulary or intent** with these genres.

### 1. Operations / multi-site

- “Which locations are noise this week?”
- “Who’s got the worst repeat callouts?”
- “Stack our sites by downtime”

**Signals:** cross-site / regional / compare-sites language → often **`OPERATIONS_MANAGER`**.

### 2. Maintenance / facilities

- “What’s overdue on PM?”
- “Mean time to repair across my area?”
- “Who’s drowning in work orders?” (may route as **people aggregate**)

**Signals:** maintenance, PM, breakdown, MTTR → **`MAINTENANCE_MANAGER`**.

### 3. Engineer / technician

- “What’s on my plate today?”
- “Anything assigned to me?”
- “Do we have spare parts for this job?”

**Signals:** assigned to me / my tickets / parts → **`ENGINEER_TECHNICIAN`** (checked **before** generic maintenance patterns).

### 4. Finance / commercial

- “Where’s the money going?”
- “Over budget where?”
- “Cost curve last quarter?”

**Signals:** cost, budget, ROI, margin → **`FINANCE_MANAGER`**.

### 5. Compliance / quality / risk

- “Audit-ready?”
- “Any regulatory gaps?”
- “What would an inspector flag?”

**Signals:** compliance, regulatory, audit readiness → **`COMPLIANCE_MANAGER`**.

### 6. Leadership

- “Biggest operational bet right now?”
- “Executive-style summary of health”
- “Where are we leaking efficiency?”

**Signals:** CEO/COO, strategic, business-wide, operational health → **`EXECUTIVE_LEADERSHIP`**.

### 7. Site / frontline manager

- “What needs me today at my site?”
- “Are we inspection-ready here?”
- “Incomplete tasks on my floor?”

**Signals:** my site, our facility, inspection-ready, today’s attention → **`SITE_MANAGER`**.

### 8. Asset / estates director

- “Where should capex go?”
- “Lifecycle view of the estate”
- “Which assets to mothball vs replace?”

**Signals:** lifecycle, portfolio, capex, estates → **`ASSET_DIRECTOR`**.

## Pre-built button copy vs real users

UI **quick prompts** can use fixed strings; in production, users will ask **variations**. Backend support comes from:

- Broader **regex lists** in `src/chat/utils/enhanced-question-classifier.util.ts`
- **Persona ordering** (more specific roles first to reduce collisions)
- **System prompt** instruction to treat **paraphrases** as first-class in `src/chat/utils/enhanced-prompt-builder.util.ts`

## Sample “button-style” prompts (also works as API `content`)

Use these in `POST .../messages` to regression-test:

1. What needs attention today?
2. Top recurring issues across all sites?
3. Show overdue maintenance tasks?
4. Which sites are at compliance risk and why?
5. What should I prioritise?
6. Which assets are most likely to fail soon?
7. Where are we losing the most time or efficiency?
8. Which issues have been open the longest?
9. How do sites compare this week?
10. What risks are increasing right now?

## Pass / fail checklist

| Check | Pass criteria |
|--------|----------------|
| Primitives | Responses reflect status / issues / prediction / recommendation / why when questions clearly imply those intents (see logs). |
| Personas | For phrasing that matches persona regexes, answers emphasize the right lens (cost vs compliance vs field work). |
| Paraphrases | Casual or abbreviated questions still get sensible routing (site list, aggregate, asset, or unknown-with-context). |
| Site lists | “List my sites”, “accessible facilities”, etc. hit **site_query** (reuses legacy `isSiteQuery` logic). |
| Assets | Names mentioned in flexible ways resolve via enhanced **or** legacy asset extraction. |

## Known limits

- Classification is **pattern-based**, not embedding-based; **novel slang** may miss persona labels until patterns are extended — the **model** still answers using aggregate/asset context when routing provides data.
- **`userPersona` is optional**; absence only means persona-specific prompt **stanzas** are omitted, not that the question fails.

## Files touched for this behavior

- `src/chat/utils/enhanced-question-classifier.util.ts` — primitives, personas, types, `isSiteQuery` integration
- `src/chat/utils/enhanced-prompt-builder.util.ts` — system prompt + paraphrase instruction
- `src/chat/chat.service.ts` — orchestration, dual asset-name extraction, greeting copy hints
