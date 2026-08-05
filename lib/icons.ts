/**
 * The icon vocabulary, declared once.
 *
 * Twelve icons, all from `lucide-react`, which arrives with shadcn. There is
 * never a second icon set — two sets means two visual grammars. Importing
 * straight from `lucide-react` across a dozen files is how one concept ends up
 * with three different glyphs, so every component imports from here.
 *
 * Rules that are meaning rather than taste:
 *
 *   - **`TriangleAlert` is reserved for red flags**, exactly like the `--flag`
 *     colour. Glyph and colour carry the same meaning and always appear
 *     together, in `components/FlagPanel.tsx` and nowhere else.
 *   - **`User` versus `Building2` does real work.** A chain reads
 *     Person → Company → Company → Company, and the glyph is what lets a
 *     non-technical reader see where the human sits without parsing names.
 *   - Size: `size-4` inline with text, `size-5` for a section heading, `size-8`
 *     only inside an empty state.
 *   - Colour comes from the parent through `currentColor`; never hardcode a fill.
 *   - Decorative icons take `aria-hidden`, icon-only buttons take an `aria-label`.
 *
 * If a thirteenth is needed, the screen probably wants clearer words instead.
 */

export {
  Search, // search input
  X, // clear search
  ChevronRight, // collapsed owner row
  ChevronDown, // expanded owner row
  User, // a Person node
  Building2, // a Company node
  Landmark, // jurisdiction
  TriangleAlert, // red flags — nothing else
  RefreshCw, // retry after a database error
  GitCompare, // compare view
  Equal, // the total line in a chain breakdown
  Check, // selected in the compare picker
} from 'lucide-react'
