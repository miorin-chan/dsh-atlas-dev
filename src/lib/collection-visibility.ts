// Public export of @deepseek-ai/dsh-official-bundles 0.3.0-rc.4, src/plugin-manager.ts.
import { HIDDEN_BUNDLES } from '@deepseek-ai/dsh-official-bundles'
import type { CollectionTarget } from './collection-types.js'

export { HIDDEN_BUNDLES }

/** The editor only orders visible members. Keep hidden targets in their saved slots on a round trip. */
export function preserveHiddenMembers(
  draft: readonly CollectionTarget[],
  saved: readonly CollectionTarget[],
): CollectionTarget[] {
  const members = draft.filter(target => !HIDDEN_BUNDLES.has(target.packageName))
  saved.forEach((target, index) => {
    if (HIDDEN_BUNDLES.has(target.packageName)) members.splice(index, 0, target)
  })
  return members
}
