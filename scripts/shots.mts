import { addSiblingPlugin, openPackage, q, revealTarget, type Pilot } from '@miorin/dsh-plugin-shots'

const panel = q('[data-atlas-dev-panel]')

const pilot: Pilot = {
  async seed(fixture) {
    for (const bundle of ['dsh-atlas-profile', 'dsh-workspace-switcher', 'dsh-plugin-search']) await addSiblingPlugin(fixture, bundle)
  },
  scenes: [{
    id: 'main',
    async capture(page) {
      await openPackage(page, '@miorin/dsh-atlas-dev')
      const witness = await page.waitFor(`(() => {
        const el = (${panel});
        const rows = [...(el?.querySelectorAll('[data-atlas-dev-bundle]') ?? [])].map(row => ({
          bundle: row.getAttribute('data-atlas-dev-bundle'),
          source: row.getAttribute('data-local-dev-mode'),
        }));
        if (!el || rows.length < 3 || rows.some(row => row.source !== 'local')) return false;
        return { heading: el.querySelector('h4')?.innerText, rows };
      })()`)
      await revealTarget(page, panel)
      return { finder: panel, padding: 18, isolate: true, witness }
    },
  }],
}
export default pilot
