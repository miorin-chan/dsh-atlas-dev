import { addSiblingPlugin, clickControl, openPackage, q, revealTarget, type Pilot } from '@miorin/dsh-plugin-shots'

const panel = q('[data-atlas-dev-panel]')
const managerDetail = q('[data-plugin-detail="@miorin/dsh-atlas-atlas"]')
const shortcut = q('[data-atlas-dev-shortcut]')

const pilot: Pilot = {
  async seed(fixture) {
    for (const bundle of ['dsh-atlas-atlas', 'dsh-workspace-switcher', 'dsh-plugin-search']) await addSiblingPlugin(fixture, bundle)
  },
  scenes: [{
    id: 'entry',
    async capture(page) {
      await openPackage(page, '@miorin/dsh-atlas-atlas')
      const witness = await page.waitFor(`(() => {
        const detail = (${managerDetail});
        const entry = (${shortcut});
        const heading = detail?.querySelector('[data-atlas-manager] h4');
        if (!entry?.getClientRects().length || !heading) return false;
        if (!heading.parentElement?.contains(entry)) return false;
        return { title: entry.innerText.trim(), heading: heading.innerText.trim() };
      })()`)
      await revealTarget(page, shortcut)
      return { finder: managerDetail, frame: [q('[data-atlas-manager] .dsh-atlas-manager-heading-row'), q('[data-atlas-manager] [data-atlas="session"]')], padding: 18, witness }
    },
  }, {
    id: 'main',
    async capture(page) {
      // After the entry scene, reach the panel through the manager's development entry.
      if (await page.eval(`Boolean(${shortcut})`)) {
        await clickControl(page, shortcut, 'Atlas manager development entry')
        await page.waitFor(`Boolean(${q('[data-plugin-detail="@miorin/dsh-atlas-dev"]')})`)
      }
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
