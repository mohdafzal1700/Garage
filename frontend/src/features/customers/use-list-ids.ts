import { useId } from 'react'

/** Ids that link make/model inputs to their <datalist> suggestions. */
export function useListIds() {
  const id = useId()
  return { makeListId: `${id}-makes`, modelListId: `${id}-models` }
}
