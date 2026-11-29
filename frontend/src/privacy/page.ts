import { t, type Lang } from '../i18n/strings'
import { SITE_URL } from '../ui/inviteShare'
import { PRIVACY_PATH, PRIVACY_SECTIONS, type PrivacySection } from './sections'

/*
 * The privacy note as a page of its own (`/privacy/index.html`), made when the site is built (vite.config.ts)
 * from the same strings and the same section list as the in-app sheet. It is the public link a sign-in
 * provider's consent screen asks for, so it has to open without the app: static HTML, no script, nothing loaded
 * but the site's icon.
 */

export const PRIVACY_URL = `${SITE_URL}${PRIVACY_PATH}`
export const PRIVACY_FILE = `${PRIVACY_PATH.slice(1)}index.html`
export const PRIVACY_PAGE_TITLE = 'Gulabi Gali · Privacy'

/** English first, then Hinglish; each with the `lang` its text is in (Hinglish is Hindi in Latin letters). */
const LANGS: { lang: Lang; tag: string }[] = [
  { lang: 'en', tag: 'en' },
  { lang: 'hi', tag: 'hi-Latn' },
]

export const escapeHtml = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

/** No script at all, and nothing fetched but the icon. */
const POLICY = `default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; base-uri 'none'; form-action 'none'`

// the site's plum, cream, pink and sandstone (index.css)
const STYLE =
  'body{margin:0;padding:24px 16px 48px;background:#2a1d24;color:#f5e6d8;font:16px/1.55 system-ui,sans-serif}' +
  'main{max-width:40em;margin:0 auto}h1{margin:0 0 4px;font-size:26px;color:#e4917a}' +
  'h2{margin:0 0 4px;font-size:22px}h3{margin:20px 0 4px;font-size:17px;color:#d9b382}p{margin:0 0 10px}' +
  'section{margin-top:28px;padding-top:20px;border-top:1px solid rgb(245 230 216/.25)}' +
  'a{color:#e4917a;font-weight:700}.meta{color:#d9b382;font-size:14px}'

function policyIn(
  { lang, tag }: (typeof LANGS)[number],
  sections: readonly PrivacySection[],
  updated: string,
): string {
  const day = escapeHtml(updated)
  const body = sections
    .map(([title, text], i) => {
      const heading = title !== sections[i - 1]?.[0] ? `        <h3>${escapeHtml(t(title, lang))}</h3>\n` : ''
      return `${heading}        <p>${escapeHtml(t(text, lang))}</p>`
    })
    .join('\n')
  return `      <section lang="${tag}">
        <h2>${escapeHtml(t('privacyTitle', lang))}</h2>
        <p class="meta">${escapeHtml(t('privacyUpdated', lang))}: <time datetime="${day}">${day}</time></p>
${body}
        <p><a href="/">${escapeHtml(t('privacyHome', lang))}</a></p>
      </section>`
}

export interface PrivacyPageOptions {
  /** The day the note last changed, `YYYY-MM-DD`. */
  updated: string
  /** The paragraphs to write; the build's own (with or without the Web Analytics line) unless given. */
  sections?: readonly PrivacySection[]
}

/** The page's HTML: the whole note in English, then in Hinglish. */
export function privacyPage({ updated, sections = PRIVACY_SECTIONS }: PrivacyPageOptions): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta http-equiv="Content-Security-Policy" content="${POLICY}" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="theme-color" content="#2a1d24" />
    <meta name="robots" content="index,follow" />
    <title>${escapeHtml(PRIVACY_PAGE_TITLE)}</title>
    <meta name="description" content="What Gulabi Gali keeps about you, in plain words: English and Hinglish." />
    <link rel="canonical" href="${escapeHtml(PRIVACY_URL)}" />
    <link rel="icon" type="image/svg+xml" href="/icon.svg" />
    <style>${STYLE}</style>
  </head>
  <body>
    <main>
      <h1>${escapeHtml(PRIVACY_PAGE_TITLE)}</h1>
${LANGS.map((l) => policyIn(l, sections, updated)).join('\n')}
    </main>
  </body>
</html>
`
}
