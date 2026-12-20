import { addSiblingPlugin, clickControl, openPackage, q, revealTarget, type Pilot } from '@miorin/dsh-plugin-shots'

const panel = q('[data-atlas-dev-panel]')
const mobile = '@miorin/dsh-atlas-mobile'
const toggle = q(`[data-atlas-dev-expand="${mobile}"]`)
const managerDetail = q('[data-plugin-detail="@miorin/dsh-atlas-atlas"]')
const shortcut = q('[data-atlas-dev-shortcut]')

const pilot: Pilot = {
  async seed(fixture) {
    for (const bundle of ['dsh-atlas-mobile', 'dsh-atlas-atlas', 'dsh-atlas-workspace']) await addSiblingPlugin(fixture, bundle)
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
      await page.waitFor(`(${toggle})?.getAttribute('aria-expanded') === 'false'`)
      await clickControl(page, toggle, 'Mobile Atlas development sources')
      const witness = await page.waitFor(`(() => {
        const el = (${panel});
        const toggle = (${toggle});
        const row = toggle?.closest('[data-atlas-dev-bundle]');
        const membersBody = row?.querySelector('[data-atlas-dev-members-body]');
        const members = [...(membersBody?.querySelectorAll('[data-local-dev-member]') ?? [])].map(member => ({
          name: member.getAttribute('data-local-dev-member'),
          source: member.getAttribute('data-local-dev-member-mode'),
          selection: member.querySelector('[aria-checked="true"], [aria-selected="true"], [data-state="checked"]')?.innerText.trim(),
          text: member.innerText.trim(),
        }));
        if (toggle?.getAttribute('aria-expanded') !== 'true' || row?.getAttribute('data-local-dev-mode') !== 'local'
          || members.length !== 3 || members.some(member => !member.text)) return false;
        return { heading: el.querySelector('h4').innerText, bundle: row.getAttribute('data-atlas-dev-bundle'),
          source: row.getAttribute('data-local-dev-mode'), count: toggle.querySelector('.dsh-atlas-dev-count')?.innerText,
          expanded: toggle.getAttribute('aria-expanded'), members };
      })()`)
      await revealTarget(page, panel)
      return { finder: panel, padding: 18, isolate: true, witness }
    },
  }],
}
export default pilot
