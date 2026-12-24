import { addSiblingPlugin, clickDisplayed, openPlugins, q, type Pilot } from '@miorin/dsh-plugin-shots'

const panel = q('[data-atlas-dev-panel]')
const tab = (id: string) => q(`[data-plugin-header-part="tabs"] [role="tab"][id$="-${id}"]`)
const bundles = [
  'dsh-atlas-profile', 'dsh-atlas-universe', 'dsh-plugin-search', 'dsh-quick-phrases', 'dsh-session-draft',
  'dsh-session-sounds', 'dsh-session-title-history', 'dsh-session-unread', 'dsh-workspace-switcher',
]
const collections = [
  { name: '会话整理', members: ['dsh-session-unread', 'dsh-session-sounds', 'dsh-session-draft', 'dsh-session-title-history'] },
  { name: '插件页', members: ['dsh-atlas-universe', 'dsh-plugin-search', 'dsh-atlas-profile'] },
]

const pilot: Pilot = {
  async seed(fixture) {
    for (const bundle of bundles) await addSiblingPlugin(fixture, bundle)
  },
  scenes: [{
    id: 'main',
    async capture(page, { locale }) {
      await openPlugins(page, locale)
      const requests = collections.map(({ name, members }) => JSON.stringify({
        action: 'save', name, members: members.map(member => ({ kind: 'bundle', packageName: `@miorin/${member}` })),
      }))
      await page.eval(`(async () => {
        const have = await (globalThis.__DSH_TRANSPORT__?.fetch ?? fetch)('/api/dsh-atlas-dev/collections', {
          method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"action":"snapshot"}',
        }).then(response => response.json());
        if (have.value.collections.length) return;
        for (const body of ${JSON.stringify(requests)}) {
          await (globalThis.__DSH_TRANSPORT__?.fetch ?? fetch)('/api/dsh-atlas-dev/collections', {
            method: 'POST', headers: { 'content-type': 'application/json' }, body,
          });
        }
      })()`)
      await clickDisplayed(page, tab('dsh-atlas-dev'), 'Dev tab')
      const witness = await page.waitFor(`(() => {
        const el = (${panel});
        const rows = [...(el?.querySelectorAll('[data-atlas-dev-bundle]') ?? [])].map(row => ({
          bundle: row.getAttribute('data-atlas-dev-bundle'),
          source: row.getAttribute('data-local-dev-mode'),
        }));
        const saved = [...(el?.querySelectorAll('[data-atlas-dev-collection]') ?? [])].map(row => row.getAttribute('data-atlas-dev-collection-state'));
        if (!el || rows.length < ${bundles.length} || rows.some(row => row.source !== 'local') || saved.length !== ${collections.length}) return false;
        return { heading: el.querySelector('h2')?.innerText, rows, saved };
      })()`)
      return { finder: q('[data-plugin-body]'), padding: 0, isolate: true, witness }
    },
  }],
}
export default pilot
