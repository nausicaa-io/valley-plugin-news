import type { ValleyPluginApi, ValleyPluginModule } from '@valley/plugin-sdk'
import { PAGE_CSS, registerNewsPage } from './page'
import { PANEL_CSS, registerNewsPanel } from './panel'
import { SETTINGS_CSS, registerNewsSettings } from './settings'
import { VIEWS_CSS } from './views'
import { SOURCES_CSS } from './sources'
import { REFERENCE_CSS, registerNewsReference } from './reference'
import { registerNewsDetails } from './details'
import en from '../locales/en.json'
import de from '../locales/de.json'
import es from '../locales/es.json'
import fr from '../locales/fr.json'
import zh from '../locales/zh-CN.json'

/** News: a left-sidebar article list (its Icon Rail entry), a page with its footer details and Sources editor, and a Settings page for the feeds and their parsing rules. */
export function register(api: ValleyPluginApi) {
  const offCatalogs = api.ui.registerCatalogs({ en, de, es, fr, 'zh-CN': zh })
  const t = (key: string) => { const result = api.ui.t(key); return result === key ? (en as Record<string, string>)[key] ?? key : result }
  const style = document.createElement('style')
  style.id = 'news-styles'
  style.textContent = VIEWS_CSS + PANEL_CSS + PAGE_CSS + SETTINGS_CSS + SOURCES_CSS + REFERENCE_CSS
  document.getElementById(style.id)?.remove()
  document.head.appendChild(style)
  registerNewsPanel(api, { t })
  const offReference = registerNewsReference(api, { t })
  registerNewsPage(api, { t })
  registerNewsSettings(api, { t })
  const offDetails = registerNewsDetails(api, t)
  return () => { offCatalogs(); offDetails(); offReference(); style.remove() }
}
const plugin: ValleyPluginModule = { register }
export default plugin
