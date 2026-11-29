import { describe, expect, it } from 'vitest'
import { t } from '../i18n/strings'
import { escapeHtml, PRIVACY_FILE, PRIVACY_URL, privacyPage } from './page'
import { PRIVACY_PATH, PRIVACY_SECTIONS, type PrivacySection } from './sections'

const html = privacyPage({ updated: '2026-11-29' })
/** One language's half of the page: its `<section lang>`, to the section's end. */
const half = (tag: string) => new RegExp(`<section lang="${tag}">([\\s\\S]*?)</section>`).exec(html)![1]!

describe('the public privacy page', () => {
  it('goes to /privacy/ and names itself there', () => {
    expect(PRIVACY_FILE).toBe('privacy/index.html')
    expect(PRIVACY_PATH).toBe('/privacy/')
    expect(PRIVACY_URL).toBe('https://gulabi-gali.manishbisht.me/privacy/')
    expect(html).toContain('<link rel="canonical" href="https://gulabi-gali.manishbisht.me/privacy/" />')
    expect(html).toContain('<meta name="robots" content="index,follow" />')
    expect(html).toContain('<title>Gulabi Gali · Privacy</title>')
    expect(html).toContain('<h1>Gulabi Gali · Privacy</h1>')
  })

  it('has every heading and paragraph of the sheet’s list, escaped, in English and then in Hinglish', () => {
    expect(html.indexOf('<section lang="en">')).toBeLessThan(html.indexOf('<section lang="hi-Latn">'))
    for (const [lang, tag] of [
      ['en', 'en'],
      ['hi', 'hi-Latn'],
    ] as const) {
      const text = half(tag)
      expect(text).toContain(`<h2>${escapeHtml(t('privacyTitle', lang))}</h2>`)
      let at = 0
      for (const [title, body] of PRIVACY_SECTIONS) {
        expect(text, title).toContain(`<h3>${escapeHtml(t(title, lang))}</h3>`)
        // in the list's order
        const found = text.indexOf(`<p>${escapeHtml(t(body, lang))}</p>`, at)
        expect(found, body).toBeGreaterThanOrEqual(at)
        at = found
      }
      // a heading is written once, however many paragraphs stand under it
      expect(text.split(`<h3>${escapeHtml(t('privacyStoredTitle', lang))}</h3>`)).toHaveLength(2)
      expect(text).toContain(`${t('privacyUpdated', lang)}: <time datetime="2026-11-29">2026-11-29</time>`)
      expect(text).toContain(`<a href="/">${t('privacyHome', lang)}</a>`)
      expect(text).toContain('gulabi-gali@manishbisht.me')
    }
    // the strings do hold characters that need escaping, and none got through raw
    expect(t('privacyStoredGoing', 'en')).toMatch(/["']/)
    expect(html).toContain('When you tap &quot;I&#39;ll come&quot; on a poster')
    expect(html.replace(/<style>[\s\S]*?<\/style>/, '')).not.toMatch(/>[^<]*["'][^<]*</)
  })

  it('says what signing in shares, under "What we keep"', () => {
    const i = PRIVACY_SECTIONS.findIndex(([, body]) => body === 'privacySignIn')
    expect(PRIVACY_SECTIONS[i]![0]).toBe('privacyStoredTitle')
    // the last paragraph of that group
    expect(PRIVACY_SECTIONS[i + 1]![0]).not.toBe('privacyStoredTitle')
    expect(half('en')).toContain('Sign-in is run by Clerk')
    expect(half('hi-Latn')).toContain('Login Clerk (hamari login service) sambhalta hai')
  })

  it('names Web Analytics only when its list does (the build’s flag; off under test)', () => {
    expect(html).not.toMatch(/Cloudflare/)
    const sections: PrivacySection[] = [...PRIVACY_SECTIONS, ['privacyStoredTitle', 'privacyAnalytics']]
    const withIt = privacyPage({ updated: '2026-11-29', sections })
    expect(withIt).toContain(escapeHtml(t('privacyAnalytics', 'en')))
    expect(withIt).toContain(escapeHtml(t('privacyAnalytics', 'hi')))
  })

  it('escapes whatever it is given', () => {
    expect(privacyPage({ updated: '"><script>alert(1)</script>' })).not.toContain('<script')
  })

  it('runs no script and loads nothing of the app: a policy that allows none, and no script tag', () => {
    expect(html).not.toMatch(/<script/i)
    expect(html).not.toMatch(/\/assets\/|\.js\b|rel="modulepreload"|rel="stylesheet"/)
    const policy = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html)![1]!
    expect(policy).toContain("default-src 'none'")
    expect(policy).not.toMatch(/script-src|connect-src/)
  })
})
