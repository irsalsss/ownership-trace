import { ExampleChips } from '@/components/ExampleChips'
import { SearchInput } from '@/components/SearchInput'

/**
 * Landing.
 *
 * The scenario is stated in one line, because a reader who arrives without
 * context has to know within seconds what question this tool answers. Then the
 * search, then the four bidders as one-click entry points — the chips exist so
 * that reaching a real answer never requires knowing a company name in advance
 * (FR-002, SC-001).
 */
export default function HomePage() {
  return (
    <div className="mx-auto w-full max-w-5xl space-y-10 px-5 py-12">
      <header className="space-y-3">
        <h1 className="text-3xl font-semibold tracking-tight">
          Who really controls this company?
        </h1>
        <p className="max-w-2xl text-muted-foreground">
          A transit authority is awarding a construction contract to one of four
          bidders. Each is owned through layers of holding companies. Enter a
          company and see the people who ultimately control it, with the
          multiplication down every chain written out rather than hidden.
        </p>
      </header>

      <section className="space-y-4">
        <h2 className="sr-only">Search companies</h2>
        <SearchInput />
      </section>

      <section className="space-y-4">
        <h2 className="text-sm font-medium text-muted-foreground">
          Or start with one of the four bidders
        </h2>
        <ExampleChips />
      </section>
    </div>
  )
}
