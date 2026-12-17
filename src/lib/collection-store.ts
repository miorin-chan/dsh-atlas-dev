import type { DomainFacility, DomainSpec, KvTable } from '@deepseek-ai/dsh-storage-domain'
import type { ZodType } from 'zod'
import {
  COLLECTIONS_DOMAIN,
  normalizeCollectionRecord,
  type CollectionStore,
  type PluginCollection,
} from './collection-types.js'

const collectionRecordSchema = {
  parse(value: unknown): PluginCollection {
    return normalizeCollectionRecord(value)
  },
  safeParse(value: unknown) {
    try {
      return { success: true as const, data: normalizeCollectionRecord(value) }
    } catch (error) {
      return { success: false as const, error }
    }
  },
} as unknown as ZodType<PluginCollection>

const COLLECTIONS_DOMAIN_SPEC = {
  name: COLLECTIONS_DOMAIN,
  version: 1,
  layout: 'per-record',
  tables: {
    collections: { valueSchema: collectionRecordSchema },
  },
} satisfies DomainSpec

class DomainCollectionStore implements CollectionStore {
  constructor(private readonly table: KvTable<string, PluginCollection>) {}

  async all(): Promise<readonly PluginCollection[]> {
    return [...this.table.entries()].map(([, collection]) => collection)
  }

  async get(id: string): Promise<PluginCollection | undefined> {
    return this.table.get(id)
  }

  async put(collection: PluginCollection): Promise<void> {
    await this.table.put(collection.id, collection)
  }

  async delete(id: string): Promise<boolean> {
    return await this.table.delete(id)
  }
}

/** Open the profile-scoped collection records and keep the domain handle until disposed. */
export async function openCollectionStore(facility: DomainFacility): Promise<{
  readonly store: CollectionStore
  readonly close: () => Promise<void>
}> {
  const domain = await facility.open(COLLECTIONS_DOMAIN_SPEC)
  return {
    store: new DomainCollectionStore(domain.table('collections')),
    close: async () => { await domain.close() },
  }
}
