/**
 * The disclosure threshold band, declared once.
 *
 * `lib/request.ts` needs the default to fill in an absent `?threshold=`, and
 * `components/ThresholdSlider.tsx` needs it as the slider's starting value. Those
 * are the same graded number, and a second copy is how the API default and the
 * control the reader actually moves end up disagreeing.
 *
 * It lives in its own module rather than in `lib/request.ts` so that a client
 * component can import the constant without dragging `ApiError` — and the whole
 * request-validation path — into the browser bundle.
 *
 * Fractions, never percentages. FR-012 fixes the band at 5%–50%; the API accepts
 * the full [0, 1] range, so `MIN`/`MAX` are a client constraint and `DEFAULT` is
 * shared by both sides.
 */

export const MIN_THRESHOLD = 0.05
export const MAX_THRESHOLD = 0.5
export const DEFAULT_THRESHOLD = 0.25
