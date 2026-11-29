import { ANALYTICS_ON } from '../buildFlags'
import type { StringKey } from '../i18n/strings'

/** One paragraph of the privacy note and the heading it stands under: `[heading, paragraph]`. */
export type PrivacySection = [StringKey, StringKey]

/**
 * The privacy note, in order: what the in-app sheet (ui/PrivacySheet.tsx) shows and what the public page at
 * `/privacy/` is made from (privacy/page.ts), so the two cannot drift. Paragraphs under the same heading
 * follow one another; the heading is written once.
 */
export const PRIVACY_SECTIONS: PrivacySection[] = [
  ['privacyStoredTitle', 'privacyStored'],
  ['privacyStoredTitle', 'privacyStoredHeld'],
  ['privacyStoredTitle', 'privacyStoredInvites'],
  ['privacyStoredTitle', 'privacyStoredCounters'],
  ['privacyStoredTitle', 'privacyStoredWaitlist'],
  ['privacyStoredTitle', 'privacyStoredPosters'],
  ['privacyStoredTitle', 'privacyStoredGoing'],
  ['privacyStoredTitle', 'privacyStoredTombstone'],
  ['privacyStoredTitle', 'privacyStoredErrors'],
  ['privacyStoredTitle', 'privacyStoredPush'],
  // the Web Analytics line, only in a build that counts visits with it
  ...(ANALYTICS_ON ? ([['privacyStoredTitle', 'privacyAnalytics']] as PrivacySection[]) : []),
  ['privacyStoredTitle', 'privacySignIn'],
  ['privacyBenchTitle', 'privacyBench'],
  ['privacyReportsTitle', 'profilePrivacy'],
  ['privacyReportsTitle', 'privacyReportsKept'],
  ['privacyLocationTitle', 'privacyLocation'],
  ['privacyDeleteTitle', 'privacyDelete'],
  ['privacyContactTitle', 'privacyContact'],
]

/** Where the public page lives on the site. */
export const PRIVACY_PATH = '/privacy/'
