# Feature Specification: Beneficial Ownership Explorer

**Feature Branch**: `main` — the feature directory is `001-beneficial-ownership-explorer`, but
this is a solo 48-hour assignment with no reviewers on the git flow, so work proceeds on `main`.
See `plan.md` § Branch note.

**Created**: 2026-08-05

**Status**: Approved — `plan.md`, `tasks.md` (91 tasks) and `commits.md` (75 commits) are derived
from this document. Changing a requirement now means re-running `/speckit-analyze`.

**Input**: User description: "I need you to do this @docs/wexa-ai.pdf @docs/wexa-ai-draft.md"

Plus: "can we add data visualization to visualize the graph database" — User Story 6, FR-038
to FR-049, SC-014 to SC-018. Deliberately last and deliberately supplementary.

## Overview

A city transit authority is awarding an infrastructure contract. Four companies have bid.
On paper they are unrelated: different names, different addresses, different directors.
Ownership Trace answers the question a procurement officer cannot answer from the filings
alone:

> Who really controls each bidder, and are any two bidders controlled by the same person?

Control is rarely direct. A person owns a holding company, which owns another holding
company, which owns the bidder. The product's job is to follow those chains, multiply the
stakes along each one, add up every chain that reaches the same person, and show the
resulting percentage together with the arithmetic that produced it. A procurement officer,
journalist, or compliance analyst with no technical background must be able to read the
result and repeat the reasoning out loud.

The default disclosure threshold is 25%, the level used by FATF, the EU anti money
laundering directives, and the UK PSC register. The threshold is adjustable, because the
most interesting ownership patterns sit either just under it or only clear it once several
small chains are added together.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Find who really controls a company (Priority: P1)

A procurement officer opens the tool knowing only a company name. They type part of the
name, pick the company from the results, and land on a page that leads with the answer: a
ranked list of the people who ultimately control the company and the percentage each one
holds. Opening any one of those people reveals every ownership chain that reaches the
company, indented step by step, with the multiplication written out and totalled.

**Why this priority**: This is the product. Search plus the owner list plus the visible
arithmetic is the smallest thing that answers the question the tool exists to answer, and
it is the element the evaluation weighs most heavily. Without it there is no product; with
only it there is a usable one.

**Independent Test**: Search for "Cascadia", open the company, confirm the named
controlling person appears with a total effective stake near 39.9%, expand them, and
confirm two separate chains are shown with their own products (26.4% and 13.5%) summing to
the total.

**Acceptance Scenarios**:

1. **Given** the landing page, **When** the officer types at least two characters of a
   company name, **Then** matching companies are listed with jurisdiction, bidders on the
   contract shown first.
2. **Given** a company page for a company with indirect owners, **When** the page loads,
   **Then** the beneficial owners panel appears above every other panel, showing a headline
   count and a list ranked by effective ownership, each row carrying the person's name,
   effective percentage, and how many chains reach them.
3. **Given** an owner row, **When** the officer expands it, **Then** every chain is listed
   separately as an indented sequence of entities with the stake at each step, followed by
   the multiplication of those stakes and its result.
4. **Given** a person reached by more than one chain, **When** their row is read, **Then**
   the effective percentage equals the sum of the individual chain results, not the largest
   one.
5. **Given** a company whose ownership contains a circular arrangement, **When** the owners
   are computed, **Then** the page returns a result rather than hanging or erroring.
6. **Given** a company with no controlling person above the threshold, **When** the page
   loads, **Then** an empty state explains that and offers a lower threshold as the next
   action.
7. **Given** the landing page, **When** a first-time visitor arrives with no company in
   mind, **Then** the contract scenario is named in one line and four example companies are
   offered as one-click starting points, each labelled with what makes it interesting.

---

### User Story 2 - Compare the bidders for shared control (Priority: P2)

The officer selects the bidders on the contract and asks whether any two of them answer to
the same person. The result names each shared controller, the companies they control, their
effective stake in each, and the intermediate entity where the chains meet.

**Why this priority**: It is the reason the framing scenario exists and the question a
relational database handles least gracefully. It depends on the same ownership computation
as Story 1 but delivers a distinct finding, and it can be demonstrated on its own.

**Independent Test**: Open the compare view with its pre-selected bidders, and confirm one
shared controller is reported across two named bidders, with an effective percentage for
each and a named meeting-point entity.

**Acceptance Scenarios**:

1. **Given** the compare view, **When** it first loads, **Then** the four bidders on the
   contract are already selected so a result appears without any setup.
2. **Given** two to four selected companies, **When** the comparison runs, **Then** every
   person controlling at least two of them at or above the threshold is listed, with the
   company names and effective percentage per company.
3. **Given** a reported shared controller, **When** their entry is read, **Then** the
   intermediate entity that sits on the chains to more than one of the selected companies
   is named.
4. **Given** a selection with nothing in common, **When** the comparison runs, **Then** the
   view states plainly that no shared control was found and presents that as a clean
   result, not an error or an empty screen.
5. **Given** fewer than two companies selected, **When** the officer attempts to compare,
   **Then** the view explains that at least two are needed instead of running.

---

### User Story 3 - Move the disclosure threshold (Priority: P3)

The officer drags the threshold from 25% down to 10% and watches owners who were previously
hidden appear, each marked as newly visible at the lower level.

**Why this priority**: It converts a static report into an investigation, and it is what
surfaces the owner sitting deliberately just under the reporting line. Story 1 is complete
and demonstrable at a fixed 25%, so this ranks below it.

**Independent Test**: On a company page, lower the threshold below 25% and confirm at least
one additional owner appears, marked as newly visible, and that the list re-orders without
the previous result disappearing during the change.

**Acceptance Scenarios**:

1. **Given** a company page at the default threshold, **When** the officer changes the
   threshold within the 5% to 50% range, **Then** the owner list and the flags recompute for
   the new value.
2. **Given** a threshold change that reveals additional owners, **When** the list updates,
   **Then** each newly qualifying owner is marked as new at this threshold.
3. **Given** an in-flight threshold change, **When** the officer is still adjusting, **Then**
   the previous result stays on screen rather than the list flashing empty.
4. **Given** an owner whose effective stake sits within a rounding step of the threshold,
   **When** the threshold is set to exactly that value, **Then** inclusion is decided on the
   unrounded value so the displayed percentage never contradicts the owner's presence or
   absence.
5. **Given** a visitor who prefers reduced motion, **When** the list re-orders, **Then** no
   animation is applied.

---

### User Story 4 - Review the red flags on a company (Priority: P4)

Below the owners, the officer reads a short panel of specific concerns: someone whose
individual chains are all below the threshold but whose total is above it, ownership that
loops back on itself, and dormant shell companies holding shares.

**Why this priority**: High value for credibility, but it is a second read of data Story 1
already surfaces. The submission stands without it.

**Independent Test**: Open the company with three sub-threshold chains and confirm a flag
naming that person, their total, and their largest single chain, all three consistent with
the owner list on the same page.

**Acceptance Scenarios**:

1. **Given** a company where a person's chains are each below the threshold but total above
   it, **When** the flags panel loads, **Then** that person is flagged with both their total
   and their largest single chain shown.
2. **Given** a company inside a circular ownership arrangement, **When** the flags panel
   loads, **Then** the loop is reported as the sequence of entities forming it.
3. **Given** a company with a dormant company among its direct shareholders, **When** the
   flags panel loads, **Then** that shareholder is named with its jurisdiction and
   incorporation year.
4. **Given** a company with none of these conditions, **When** the flags panel loads,
   **Then** it states that no flags were found rather than rendering an empty box.
5. **Given** any flag, **When** it is displayed, **Then** the warning treatment reserved for
   flags is used only here and nowhere else on the page.

---

### User Story 5 - Read the register facts (Priority: P5)

At the bottom of the company page the officer checks the plain filing details:
jurisdiction, incorporation year, status, directors and their roles, and the direct
shareholders with their stated stakes.

**Why this priority**: Necessary for the page to feel like a real register tool, and it is
where control-without-ownership becomes visible, but it is the least interesting content on
the page and is deliberately last.

**Independent Test**: Open any company and confirm jurisdiction, incorporation year, status,
directors with roles, and direct shareholders with percentages are all present and match the
loaded record.

**Acceptance Scenarios**:

1. **Given** a company page, **When** the facts panel is read, **Then** jurisdiction,
   incorporation year, and status are shown.
2. **Given** a company with directors, **When** the facts panel is read, **Then** each
   director is listed with their role.
3. **Given** a person who directs several companies without owning shares in any of them,
   **When** those companies' facts panels are read, **Then** they appear as a director on
   each and in none of the owner lists.
4. **Given** a company with direct shareholders, **When** the facts panel is read, **Then**
   each is listed with its stake and whether it is a person or a company.

---

### User Story 6 - See the ownership structure as a diagram (Priority: P6)

Having read the owner list and the written chains, the officer switches the owners panel to
a diagram. The company sits at the base, its direct shareholders one level above it, their
shareholders above those, and the controlling people at the top, with each arrow carrying
the stake it represents. What the list could not show becomes obvious at a glance: two of
the three controlling people reach the company through the same intermediate holding. On the
compare view the same diagram draws the selected bidders side by side, so the entity where
their chains meet is a visible junction rather than a sentence.

**Why this priority**: It is last on purpose, and the priority is the requirement. The
written chain breakdown is the product's answer and the thing a non-technical reader can
repeat out loud; the diagram is a second reading of numbers already on the page and adds no
fact of its own. The governing scope document permits a small supplementary graph *only*
once the chain breakdown, the flags panel and the compare view are all finished, and forbids
a graph as the primary view outright. Stories 1 to 5 are therefore hard preconditions, not
neighbours. If time runs out here, nothing is lost.

**Independent Test**: On the company whose owners arrive through a shared intermediate,
switch the owners panel to its diagram form, and confirm the shared intermediate is drawn
once with two arrows leaving it, that every entity name and stake label matches the written
chains exactly, and that a reader can point at the junction unaided.

**Acceptance Scenarios**:

1. **Given** a company page with at least one indirect owner, **When** the officer switches
   the owners panel to its diagram form, **Then** the diagram shows the company, every
   entity on every listed chain, and one arrow per stake, with no entity drawn twice.
2. **Given** an entity that appears in more than one chain, **When** the diagram is drawn,
   **Then** it is drawn as a single node with several arrows attached, not once per chain.
3. **Given** any arrow, **When** it is read, **Then** it carries the same stake percentage
   the written chain shows for that step, at the same precision; and **given** any person
   node, **Then** it carries that person's effective percentage from the owner list.
4. **Given** the diagram is on screen, **When** the officer switches back to the written
   list, **Then** the list is unchanged and no data is re-fetched.
5. **Given** a diagram with more than one controlling person, **When** the officer selects
   one, **Then** that person's chains are emphasised, the rest of the structure recedes but
   stays visible, no node moves, and the same person shows as selected in the written list.
6. **Given** two or more selected companies on the compare view, **When** the diagram is
   drawn, **Then** each appears at the base, a shared controller appears once with a route to
   each company it controls, and a company sharing nothing is drawn as a disconnected
   structure rather than omitted.
7. **Given** a threshold change that reveals additional owners, **When** the diagram updates,
   **Then** the new branches appear marked as newly visible using the same treatment the list
   uses, and the previous diagram stays on screen during the change.
8. **Given** a company inside a circular ownership arrangement, **When** the diagram is
   drawn, **Then** the loop is drawn closed and the drawing terminates.
9. **Given** a company with no owners above the threshold, **When** the diagram form is
   selected, **Then** it shows the same empty state as the list, offering a lower threshold
   as the next action.
10. **Given** a visitor using only a keyboard or a screen reader, **When** they reach the
    diagram, **Then** every node and every selection is operable, and the same relationships
    are available as text without the picture.

---

### Edge Cases

- **No owners above the threshold.** The empty state names the current threshold and offers
  a specific lower one as the next step.
- **Company identifier does not exist.** A not-found state suggests the nearest matching
  company names rather than a bare error.
- **Search returns nothing.** The officer is told no company matched and prompted to try a
  shorter fragment; the example companies stay reachable.
- **Circular ownership.** Traversal terminates and returns a result. No chain reuses a stake
  it has already traversed.
- **Chains deeper than the traversal bound.** Ownership beyond six steps is not reported; the
  interface states that traversal is bounded rather than implying the result is exhaustive.
- **Data source unreachable or waking from idle.** A plain explanation plus a retry action.
  The message acknowledges that the demo data source can pause when idle and that the first
  request may need a retry. No stack trace, no connection details, no raw error code as the
  primary message.
- **Very many qualifying owners or shared owners.** Results are capped at a stated limit and
  the cap is disclosed, so a truncated list is never read as a complete one.
- **Boundary arithmetic.** An owner at 24.98% against a 25% threshold resolves consistently:
  the comparison uses the unrounded value and the displayed number never contradicts
  inclusion.
- **Small viewport.** The chain breakdown stays readable on a phone; the digits stay aligned
  and the indentation survives.
- **Keyboard only.** Search, example companies, threshold, owner expansion, company
  selection, and every node in the diagram are all reachable and operable without a pointer,
  with a visible focus indicator.
- **A structure too large to draw legibly.** The diagram draws the heaviest portion, states
  that it is showing part of the structure and quantifies what is left out, and leaves the
  written list as the complete record. It never truncates silently.
- **Two entities with similar names.** Nodes are identified by their stored identity, not
  their display name, so two distinct companies never collapse into one node.
- **An entity reached at two different depths.** It is drawn once, at one depth, with every
  arrow still attached correctly.
- **A director who owns nothing.** Directorships are control without ownership and are never
  drawn as ownership arrows.
- **Data source unreachable while the diagram is the selected form.** The diagram shows the
  same explanation and retry as every other view, never a blank canvas.
- **Diagram on a small viewport.** At 375px it stays readable or falls back to the written
  form with an explicit note. An unreadable tangle is a failure, not a degraded state.

## Requirements *(mandatory)*

### Functional Requirements

**Search and navigation**

- **FR-001**: Users MUST be able to find a company by typing part of its name, with results
  showing the company name and jurisdiction and listing bidders on the contract first.
- **FR-002**: The landing view MUST name the contract scenario in one sentence and offer the
  four bidders as labelled one-click entry points, each label saying what is interesting
  about that company.
- **FR-003**: Selecting a search result or an example MUST open that company's detail view.
- **FR-004**: The product MUST expose exactly three destinations: the landing view, a
  company detail view, and the compare view.

**Beneficial ownership**

- **FR-005**: For a given company, the system MUST report every person who ultimately
  controls it at or above the active threshold, ranked by effective ownership descending.
- **FR-006**: Effective ownership along one chain MUST be the product of the stakes at each
  step of that chain.
- **FR-007**: Where several chains reach the same person, effective ownership MUST be the
  sum of those chains' products, and the threshold MUST be applied to that sum, never to the
  individual chains.
- **FR-008**: Each reported owner MUST expose every contributing chain as an ordered
  sequence of entity names with the stake taken at each step, the multiplication written
  out, and the resulting percentage.
- **FR-009**: Ownership chains MUST be traversed to a bounded depth of up to six steps, and
  every result set MUST be bounded by a stated limit.
- **FR-010**: Ownership MUST be traversable through both people and companies as
  intermediate holders, without the holder's type changing how a chain is computed or
  displayed.
- **FR-011**: Circular ownership MUST NOT prevent a result being returned.

**Threshold**

- **FR-012**: Users MUST be able to set the disclosure threshold anywhere from 5% to 50%,
  defaulting to 25%.
- **FR-013**: Changing the threshold MUST recompute the owner list and the flags for the new
  value.
- **FR-014**: Owners that qualify only because the threshold was lowered MUST be marked as
  newly visible at that threshold.
- **FR-015**: Threshold comparison MUST use unrounded values; rounding MUST occur only when
  a percentage is displayed.

**Comparison**

- **FR-016**: Users MUST be able to select two to four companies and ask which people
  control more than one of them at or above the threshold.
- **FR-017**: The compare view MUST arrive with the four bidders pre-selected.
- **FR-018**: For each shared controller the system MUST report their name, each company
  they control, their effective percentage in each, and the intermediate entity sitting on
  the chains to more than one of the selected companies.
- **FR-019**: When nothing is shared the system MUST say so as a definite result.

**Flags**

- **FR-020**: The system MUST flag any person whose individual chains are all below the
  threshold while their total is at or above it, showing both the total and the largest
  single chain.
- **FR-021**: The system MUST flag circular ownership involving the company, naming the
  entities in the loop.
- **FR-022**: The system MUST flag direct shareholders that are dormant companies, with
  jurisdiction and incorporation year.
- **FR-023**: Each flag MUST lead the user to the owner or entity it concerns.
- **FR-024**: The visual treatment reserved for flags MUST NOT appear anywhere that is not a
  flag.

**Register facts**

- **FR-025**: A company detail view MUST show jurisdiction, incorporation year, status,
  directors with their roles, and direct shareholders with their stated stakes and whether
  each is a person or a company.
- **FR-026**: The company detail view MUST be ordered answer first: beneficial owners, then
  the threshold control governing them, then the chain breakdowns, then flags, then register
  facts.

**Data and states**

- **FR-027**: The system MUST be populated by a repeatable load step that produces both the
  hand-authored demonstration scenario and enough plausible background companies that search
  behaves like a real register. Re-running it MUST NOT duplicate records.
- **FR-028**: The demonstration data MUST contain, at minimum: one company reached by two
  chains from the same person; two bidders sharing one controller through a common
  intermediate entity; one company with three individually sub-threshold chains from one
  person totalling above the threshold; one circular ownership arrangement; one chain six
  steps deep through offshore intermediaries; one person directing several companies while
  owning none; one dormant shell shareholder; one owner sitting just below the default
  threshold; and one company that is genuinely clean.
- **FR-029**: Every data view MUST implement four states: loading, rendered as a placeholder
  shaped like the eventual result; empty, offering a next action; not found, suggesting the
  nearest matches; and data source unreachable, with a plain explanation and a retry.
- **FR-030**: No error surface MUST expose internal diagnostics, credentials, connection
  details, or a stack trace.
- **FR-031**: The product MUST be read-only. There MUST be no path by which a user creates,
  edits, deletes, or uploads data.
- **FR-032**: All percentages MUST be presented in one consistent format and precision
  across every view.
- **FR-033**: The interface MUST state that the ownership data is synthetic and the names
  fictional.

**Quality floor**

- **FR-034**: Every view MUST be usable on a phone-sized viewport.
- **FR-035**: Every interactive element MUST be keyboard reachable with a visible focus
  indicator, and text MUST meet accessible contrast.
- **FR-036**: Any motion MUST be suppressed for users who prefer reduced motion.
- **FR-037**: Data source connection configuration MUST come from the environment, never
  from anything committed alongside the source.

**Ownership diagram (supplementary)**

- **FR-038**: The diagram MUST be a supplementary form of an existing panel, never the
  primary or default view of any destination. The written owner list and chain breakdown
  remain the default and stay reachable at all times.
- **FR-039**: The diagram MUST NOT be started before FR-001 to FR-026 are satisfied, and
  removing it MUST leave every other requirement in this specification still met. It exists
  to make an existing answer easier to see, and displays no fact the written views do not.
- **FR-040**: The diagram MUST introduce no stored data, no additional traversal, and no
  request of its own. It MUST draw exactly the entities and stakes the panel it accompanies
  is already showing at the active threshold, and nothing else.
- **FR-041**: Each distinct entity MUST be drawn exactly once however many chains pass
  through it, and each stake MUST be drawn as one directed arrow from holder to held company
  labelled with that stake's percentage. Aggregate arrows are not permitted.
- **FR-042**: People and companies MUST be visually distinguishable from one another, and the
  subject company, or companies on the compare view, MUST be distinguishable from the
  entities that own it.
- **FR-043**: A person node MUST carry that person's effective ownership, and every label
  MUST match the written view at the same precision.
- **FR-044**: Entities MUST be positioned by their distance in steps from the subject
  company, so depth on screen means traversal depth in the data.
- **FR-045**: The layout MUST be deterministic. The same data at the same threshold MUST
  produce the same arrangement every time, with no physics simulation, no random seeding, and
  no settling animation.
- **FR-046**: Users MUST be able to select one controlling person and have that person's
  chains emphasised while the rest recedes but stays visible. Selection MUST be shared with
  the written list in both directions, and selecting or clearing it MUST NOT move any node.
- **FR-047**: The diagram MUST enforce a legibility budget on how many entities it draws, and
  when a structure exceeds it MUST state that it is showing part of the structure and
  quantify what is omitted.
- **FR-048**: A circular arrangement MUST be drawn as a closed loop and MUST terminate. No
  structure may cause unbounded drawing.
- **FR-049**: The diagram MUST meet the same floor as every other view: the four states of
  FR-029, keyboard operability and visible focus per FR-035, the reduced-motion rule of
  FR-036, the phone viewport of FR-034 or an explicit fallback to the written form, the flag
  treatment reserved by FR-024, and the relationships conveyed as text to assistive
  technology without the picture.

### Key Entities

- **Company**: A registered legal entity. Unique identifier, name, jurisdiction code,
  incorporation year, status (active or dormant), and whether it is a bidder on the
  contract. May be owned, may own others, and may sit anywhere in a chain.
- **Person**: A natural person. Unique identifier, name, nationality. The endpoint of every
  ownership trace and the only entity that can be a beneficial owner.
- **Jurisdiction**: The place of registration. Code, name, and whether it is offshore.
  Companies are registered in one.
- **Ownership stake**: A directed holding from a person or a company into a company,
  carrying the share held as a fraction and the year it began. The stake is the unit that
  gets multiplied along a chain.
- **Directorship**: A person's appointment to a company, carrying a role and a start year.
  Models control without ownership and is reported separately from ownership.
- **Ownership chain**: One route from a person to a company through zero or more
  intermediate holders. Carries the ordered entity names, the ordered stakes, and the
  product of those stakes. Entity count is always one more than stake count.
- **Effective ownership**: A person's total control of a company: the sum of the products of
  every chain from them to it.

## Success Criteria *(mandatory)*

### Measurable Outcomes

**How the four observation criteria are measured.** SC-001, SC-002, SC-014 and SC-017 are the
only criteria that rest on watching a person rather than reading an artifact, and "a reader can
do it unaided" is not a pass condition anyone can re-run without a protocol. For all four:

- **Who**: one reader who has not seen the tool and did not build it, and who is not told what to
  look for. A second reader is worth having and is not required.
- **How many attempts**: one. A criterion that passes on the second try has failed — every one of
  these describes a first encounter.
- **What counts as the clock starting**: the moment the relevant view is on screen. Load time is
  measured by SC-007, not here.
- **What counts as a pass**: the reader states the answer out loud in their own words. Prompting,
  pointing, or naming the thing they were meant to find voids the attempt.
- **What is recorded**: pass or fail, the reader's own wording, and the elapsed time where the
  criterion states one. Recorded against the quickstart scenario that carries the criterion —
  V1, V2, V15 and V17 respectively.

A failure here is a copy or layout defect, not a reader defect. The finding to write down is what
they said instead.

- **SC-001**: A first-time visitor who has never seen the tool reaches a company's
  beneficial owner list within 30 seconds of arriving, without typing a company name.
- **SC-002**: A non-technical reader shown one expanded chain can state, unaided, why the
  reported percentage is what it is, and can reproduce the multiplication.
- **SC-003**: For a person reached by several chains, the displayed total equals the sum of
  the displayed chain results, to the displayed precision, on every company in the
  demonstration scenario. Where a person is reached by more chains than the interface lists,
  the total is the sum over **all** of them and the interface says the listed chains are the
  largest ones — so a reader adding up what is on screen and finding it short is told why,
  rather than left to conclude the arithmetic is wrong.
- **SC-004**: Lowering the threshold from 25% to 10% on the sub-threshold aggregation
  company reveals at least one additional owner, marked as newly visible.
- **SC-005**: The compare view identifies the shared controller behind two of the four
  bidders, and names the intermediate entity where the chains meet, on first load with no
  user configuration.
- **SC-006**: The clean bidder shows no flags and no indirect controlling owner, so the tool
  is demonstrably capable of returning a negative result.
- **SC-007**: An owner list, a comparison, and a flag set each return in under 3 seconds on
  the demonstration dataset, and the threshold control stays responsive while a result is in
  flight.
- **SC-008**: Every one of the four states can be produced on demand for each data view,
  including the unreachable data source state, and none of them shows internal diagnostics.
- **SC-009**: With the data source unavailable, every view still renders an explanation and
  a working retry; no view shows a blank screen or an untranslated error.
- **SC-010**: Re-running the data load leaves record counts unchanged.
- **SC-011**: Every company in the demonstration scenario, including the one inside the
  circular arrangement, returns a result and terminates.
- **SC-012**: Every view is operable start to finish using only a keyboard, with focus
  visible at every step, and readable at a 375px viewport width.
- **SC-013**: Search over the full dataset returns matches for a two-character fragment and
  puts the contract's bidders first.
- **SC-014**: A non-technical reader shown the diagram for a company whose owners arrive
  through a shared intermediate can name that shared entity within 15 seconds, without being
  told what to look for.
- **SC-015**: Every entity name and every percentage in the diagram matches the written view
  for the same company at the displayed precision, on every company in the demonstration
  scenario, at every threshold.
- **SC-016**: Switching a panel between its written form and its diagram form changes no
  data, issues no request, and preserves the current threshold and the selected person; and
  loading the same company twice at the same threshold produces an identical arrangement.
- **SC-017**: On the compare view a reader identifies which two of the four bidders are
  connected, and through whom, on first look with no configuration.
- **SC-018**: Deleting the diagram from the product leaves SC-001 to SC-013 and every
  acceptance scenario of Stories 1 to 5 still passing.

## Assumptions

- **Data is synthetic on purpose, not for convenience.** Open registers record ownership in
  bands and omit holdings below 25% entirely, so the central pattern of several
  sub-threshold chains aggregating past the threshold cannot be demonstrated from any open
  dataset. All company and person names are fictional, and the interface says so.
- **The audience is a non-technical reader**: a procurement officer, compliance analyst, or
  journalist. They understand percentages and company names. They do not know what a graph
  is and are never asked to.
- **Read-only, unauthenticated, single-tenant.** No accounts, no sessions, no permissions,
  no write path, no uploads. Every visitor sees the same data.
- **One scenario framing throughout.** The transit authority contract and its four bidders
  are the fixed narrative, and the demonstration data is built around them.
- **Traversal depth is capped at six steps and every result set is capped**, because the
  free-tier demo data source is small and an unbounded traversal would take down the
  instance a reviewer is clicking through. The interface discloses that results are bounded
  rather than claiming exhaustiveness.
- **Dataset size is roughly 3,000 companies and 1,200 people.** Large enough that search
  feels like a real register, small enough to be safe on 256 MB of memory.
- **Stakes are fractions, from 0 to 1, everywhere they are stored or compared.** Conversion
  to a percentage happens once, at display time.
- **The ownership arithmetic is computed by the data layer, not reassembled afterwards.**
  This is the reason the data model was chosen, and recomputing it in application code would
  delete the argument.
- **Sub-threshold and above-threshold are the only ownership classifications.** No risk
  score, no ranking model, no inference beyond the stated arithmetic.
- **A dormant status, an offshore jurisdiction, or a circular holding is a flag, not an
  accusation.** Copy states what was found; it does not allege wrongdoing.
- **The demonstration must include a clean company.** If everything in the tool looks
  suspicious the tool is not credible, so the negative control is a requirement rather than
  filler.
- **The written chain breakdown is the visualisation; the diagram is a supplement to it.**
  A non-technical reader can follow arithmetic and cannot follow a force-directed layout, so
  the written form is the answer and stays the default. A graph as the primary view is out of
  scope outright. The governing scope document permits "a small supplementary graph" once the
  chain breakdown, the flags panel and the compare view are all finished, and never before;
  Story 6 is written to exactly that boundary and is deletable without loss.
- **Layered, not force-directed.** Position comes from hop distance to the subject company,
  which is deterministic, makes traversal depth legible, and has no settling animation for the
  reduced-motion rule to suppress. This is a requirement (FR-045), not a consequence of how
  the diagram is drawn.
- **The diagram is drawn with an established library.** Two runtime dependencies are added,
  one to render and interact with a directed diagram and one to compute a deterministic
  layered layout, and both must be defensible in the follow-up interview like every other
  dependency here. No visualisation library is barred by name; FR-045's ban on physics is
  what narrows the field, and the comparison is recorded in research rather than in this
  document.
- **The library must not be allowed to reinterpret the requirements.** Node-diagram libraries
  ship dragging, panning, zooming, minimaps and free node positioning by default. FR-045 and
  FR-046 forbid nodes moving, so those defaults are switched off rather than inherited. A
  feature arriving because it was on by default is scope the interview cannot defend.
  Whatever the library does not do accessibly, the diagram still owes under FR-049; the
  text description of the structure for assistive technology is the product's obligation, not
  the library's.
- **The diagram never speaks in graph vocabulary.** It is described in the interface as an
  ownership structure. No "node", "edge", or "traversal" reaches the reader. That the picture
  also makes the stored relationships visible for the README's data-model argument is a
  by-product, not the requirement.
- **Out of scope**, restated so it is not rediscovered later: file upload of any kind,
  authentication, admin surfaces, any write path, real external data integration, and any
  analysis requiring data source plugins.
- **The 48-hour deliverable includes a hosted demo and a short screen recording**, both
  named as mandatory by the assignment brief, plus a README carrying the use case, the
  "why this data model" argument, a model diagram, setup instructions, the main queries
  explained, and screenshots.
