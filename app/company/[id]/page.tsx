/**
 * Company detail: facts, owner list, threshold slider, flag panel.
 *
 * Scaffold shell only. `params` is a Promise in Next 16 and must be awaited —
 * see SCAFFOLD §8. The real screen is docs/wexa-ai-draft.md §10.
 */
export default async function CompanyPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  return <h1>Company {id}</h1>
}
