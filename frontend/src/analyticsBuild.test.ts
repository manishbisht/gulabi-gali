/// <reference types="node" />
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'

/** The built page and every script, from a production build with or without a Web Analytics token. */
function build(token: string) {
  const out = mkdtempSync(join(tmpdir(), 'gg-analytics-'))
  try {
    const run = spawnSync('npx', ['vite', 'build', '--outDir', out, '--emptyOutDir'], {
      env: { ...process.env, VITE_API_URL: 'https://api.example.com', VITE_CF_BEACON_TOKEN: token },
      encoding: 'utf8',
    })
    expect(run.status, run.stderr).toBe(0)
    const html = readFileSync(join(out, 'index.html'), 'utf8')
    const js = readdirSync(join(out, 'assets'))
      .filter((f) => f.endsWith('.js'))
      .map((f) => readFileSync(join(out, 'assets', f), 'utf8'))
      .join('\n')
    // the public privacy page, emitted by every build (src/privacy/page.ts)
    const privacy = readFileSync(join(out, 'privacy', 'index.html'), 'utf8')
    return { html, js, privacy }
  } finally {
    rmSync(out, { recursive: true, force: true })
  }
}

it('only a build with VITE_CF_BEACON_TOKEN has the beacon, its CSP hosts, and the privacy line about it', () => {
  const on = build('0123456789abcdef0123456789abcdef')
  expect(on.html).toContain('https://static.cloudflareinsights.com/beacon.min.js')
  expect(on.html).toMatch(/script-src [^;]*https:\/\/static\.cloudflareinsights\.com/)
  expect(on.html).toMatch(/connect-src [^;]*https:\/\/cloudflareinsights\.com/)
  // the privacy sheet's section list names the line (the strings table always holds it, unquoted)
  expect(on.js).toMatch(/["'`]privacyAnalytics["'`]/)

  // the public page says the same as the sheet, and never loads the app or the beacon
  expect(on.privacy).toContain('<link rel="canonical" href="https://gulabi-gali.manishbisht.me/privacy/" />')
  expect(on.privacy).toContain('Cloudflare, an outside company, counts the visits to this site')
  expect(on.privacy).toMatch(/Cloudflare \(ek bahar ki company\) ginta hai/)
  expect(on.privacy).not.toMatch(/<script|cloudflareinsights/)

  const off = build('')
  expect(off.privacy).toContain('Sign-in is run by Clerk')
  expect(off.privacy).not.toMatch(/Cloudflare|<script/)
  expect(off.html).not.toContain('cloudflareinsights')
  expect(off.js).not.toMatch(/["'`]privacyAnalytics["'`]/)
}, 60000)
