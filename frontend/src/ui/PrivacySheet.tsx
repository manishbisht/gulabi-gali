import { t, type Lang } from '../i18n/strings'
import { PRIVACY_PATH, PRIVACY_SECTIONS as SECTIONS } from '../privacy/sections'
import { useDialog } from './useDialog'

interface Props {
  lang: Lang
  onClose: () => void
}

/** What Gulabi Gali keeps, in plain words. Linked from the intro and the profile sheet. */
export function PrivacySheet({ lang, onClose }: Props) {
  const ref = useDialog<HTMLElement>(onClose)
  return (
    <div className="auth-scrim">
      <section
        ref={ref}
        className="auth-sheet privacy-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={t('privacyTitle', lang)}
      >
        <h2>{t('privacyTitle', lang)}</h2>
        {SECTIONS.map(([title, body], i) => {
          const heading = title !== SECTIONS[i - 1]?.[0]
          return (
            <div key={body}>
              {heading && <h3>{t(title, lang)}</h3>}
              <p>{t(body, lang)}</p>
            </div>
          )
        })}
        {/* the same note as a page of its own (privacy/page.ts), to read at leisure or pass on */}
        <a className="privacy-page-link" href={PRIVACY_PATH} target="_blank" rel="noopener">
          {t('privacyOpenPage', lang)}
        </a>
        <button type="button" className="auth-close" onClick={onClose}>
          {t('privacyClose', lang)}
        </button>
      </section>
    </div>
  )
}
