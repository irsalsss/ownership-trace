# Specification Quality Checklist: Beneficial Ownership Explorer

**Purpose**: Validate specification completeness and quality before proceeding to planning
**Created**: 2026-08-05
**Feature**: [spec.md](../spec.md)

## Content Quality

- [x] No implementation details (languages, frameworks, APIs)
- [x] Focused on user value and business needs
- [x] Written for non-technical stakeholders
- [x] All mandatory sections completed

## Requirement Completeness

- [x] No [NEEDS CLARIFICATION] markers remain
- [x] Requirements are testable and unambiguous
- [x] Success criteria are measurable
- [x] Success criteria are technology-agnostic (no implementation details)
- [x] All acceptance scenarios are defined
- [x] Edge cases are identified
- [x] Scope is clearly bounded
- [x] Dependencies and assumptions identified

## Feature Readiness

- [x] All functional requirements have clear acceptance criteria
- [x] User scenarios cover primary flows
- [x] Feature meets measurable outcomes defined in Success Criteria
- [x] No implementation details leak into specification

## Notes

- Items marked incomplete require spec updates before `/speckit-clarify` or `/speckit-plan`

### Validation record — iteration 1

Issues found and fixed before this checklist was marked complete:

1. **Technology leak.** Draft prose used "graph database", "database", and "seeded" in
   requirements and assumptions. Replaced with "data source" / "data model" / "loaded"
   throughout, so the spec states *what* must hold, not *which* engine holds it. The engine
   choice stays where it belongs, in `docs/wexa-ai-draft.md` §4 and the constitution.
2. **Unbounded claim.** An early phrasing implied owner results were exhaustive. FR-009 and
   the edge case list now require the traversal bound and the result cap to be disclosed in
   the interface.
3. **Threshold boundary was untestable.** "Rounding happens at render" was a technique, not
   an outcome. Restated as FR-015 plus US3 scenario 4: inclusion is decided on the unrounded
   value and the displayed number must never contradict the owner's presence or absence.

### Deliberately retained, with reasons

- **`375px` in SC-012** and **"under 3 seconds" in SC-007** are user-observable thresholds,
  not implementation choices. They stay because "responsive" and "fast" are not testable.
- **"256 MB of memory" in Assumptions** names an environmental constraint that the traversal
  bound and dataset size exist to respect. It is recorded as a dependency of the plan, not as
  a design instruction.
- **Named demonstration entities** ("Cascadia", 39.9%, 26.4% + 13.5%) appear in the
  Independent Test lines on purpose. They come from `docs/wexa-ai-draft.md` §7 and make each
  story checkable by someone who has never read the source brief.

### Validation record — the ownership diagram (User Story 6)

Story 6, FR-038 to FR-049, SC-014 to SC-018 and seven diagram edge cases were validated
against the same checklist. Three points are worth recording because they are the ones a
reader is most likely to challenge:

1. **The scope boundary is real and is encoded as requirements, not intent.**
   `docs/wexa-ai-draft.md` §14 forbids a graph as the primary view and permits "a small
   supplementary graph" once the path breakdown, flags and compare view are finished. FR-038,
   FR-039 and FR-040 make the diagram supplementary, last, additive-only and deletable: no
   stored data, no extra traversal, no request of its own, and no fact the written views do
   not already state. SC-018 is the test — deleting the diagram must leave SC-001 to SC-013
   passing.
2. **P6 is load-bearing, not a ranking preference.** §14 makes Stories 1 to 5 hard
   preconditions. `/speckit-plan` and `/speckit-tasks` MUST NOT sequence any Story 6 work
   ahead of the tasks serving FR-001 to FR-026.
3. **The dependency constraint is a requirement, not a list.** No visualisation library is
   barred by name anywhere in this repo. FR-045 forbids physics and FR-046 forbids nodes
   moving on selection, and those two bind the library's defaults as much as our own code —
   node-diagram libraries ship dragging, panning, zooming and free positioning switched on,
   and those are disabled rather than inherited. The candidate comparison lives in
   `research.md` R24; it is an implementation decision and deliberately not in the spec.

### Downstream artifacts — all carried

Story 6 reached `spec.md`, `research.md` R24, `plan.md` (the §14 gate row, the Project Structure
tree, the Implementation Sequence item 16 and the dependency list), `tasks.md` (Phase 9,
T080–T091) and `commits.md` (C66–C75).

`quickstart.md` now carries **V15 to V18**, closing the gap this checklist recorded: V15 is
SC-014 and SC-015, V16 is SC-016, V17 is SC-017, and V18 is SC-018 — the deletion check that was
previously the only diagram assertion anywhere. T091 runs all four rather than hand-checking the
criteria itself. All four are explicitly skipped, not failed, in a build that drops US6.

`data-model.md` and `contracts/` need no change *for the diagram*: FR-040 adds no stored data, no
query and no endpoint. They were amended for a separate reason — Q5 now projects `cycleIds`
beside `cycle` so the circular-ownership flag has a link target, which FR-023 requires of every
flag and which a list of display names cannot provide.

### Source reconciliation

The spec is derived from `docs/wexa-ai.pdf` (the brief, highest authority) and
`docs/wexa-ai-draft.md` (product scope). One conflict surfaced while reading both. It was
not a spec-level concern, so it is recorded here and was fixed at its source rather than
written into the requirements:

- Brief §3 gives the connection host as `*.databases.cognodb.cloud`, and every file was
  aligned to that. **Reversed on 2026-08-05: the brief is wrong.** `cognodb.cloud` is
  NXDOMAIN at the apex, so nothing under it resolves; the provisioned instance answers on
  `<instance-id>.databases.cognodb.com` and negotiates Bolt 5.4. The host is `.com`
  everywhere now — `.env.example`, `CLAUDE.md`, `quickstart.md`, both `docs/` files and the
  constitution (1.0.1). The brief remains the highest authority on requirements; it is not
  an authority on what DNS answers. The 256 MB memory figure in `docs/wexa-ai-draft.md` §5
  was and is correct.
