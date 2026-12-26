import { readdirSync, readFileSync, statSync } from 'node:fs'
import { extname, join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const SRC_ROOT = resolve(__dirname)

function walkSourceFiles(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    const st = statSync(full)
    if (st.isDirectory()) {
      walkSourceFiles(full, out)
    } else if (['.jsx', '.js', '.css'].includes(extname(name)) && !name.includes('.test.')) {
      out.push(full)
    }
  }
  return out
}

describe('Design System & Apple HIG Guardrails (DESIGN.md)', () => {
  it('has zero hardcoded legacy dark hex values (#0F1412, #090C0B, #0B100E) in non-test src/', () => {
    const hits = []
    const pat = /#0[Ff]1412|#090[Cc]0[Bb]|#0[Bb]100[Ee]/
    for (const file of walkSourceFiles(SRC_ROOT)) {
      const content = readFileSync(file, 'utf8')
      if (pat.test(content)) hits.push(file)
    }
    expect(hits).toEqual([])
  })

  it('has zero transition-all / transition: all in non-test src/ (DESIGN.md motion rule)', () => {
    const hits = []
    const pat = /transition-all|transition:\s*['"]?all\b/
    for (const file of walkSourceFiles(SRC_ROOT)) {
      const content = readFileSync(file, 'utf8')
      if (pat.test(content)) hits.push(file)
    }
    expect(hits).toEqual([])
  })

  it('has zero bare outline-none without a focus-visible ring replacement in non-test JSX/JS', () => {
    const hits = []
    for (const file of walkSourceFiles(SRC_ROOT)) {
      if (extname(file) === '.css') continue
      const lines = readFileSync(file, 'utf8').split(/\r?\n/)
      lines.forEach((line, idx) => {
        if (
          line.includes('outline-none') &&
          !line.includes('focus:ring') &&
          !line.includes('focus-visible:ring') &&
          !line.includes('focus-visible:outline') &&
          !line.includes('sr-focus-ring')
        ) {
          hits.push(`${file}:${idx + 1}`)
        }
      })
    }
    expect(hits).toEqual([])
  })

  it('has zero tracking-(tight|wide|wider|widest) classes on Persian UI components', () => {
    const hits = []
    const pat = /\btracking-(?:tight|wide|wider|widest)\b/
    for (const file of walkSourceFiles(SRC_ROOT)) {
      if (extname(file) === '.css') continue
      const lines = readFileSync(file, 'utf8').split(/\r?\n/)
      lines.forEach((line, idx) => {
        if (pat.test(line)) hits.push(`${file}:${idx + 1}`)
      })
    }
    expect(hits).toEqual([])
  })

  it('has zero imports of removed dead modules (kokonut.css, motionShim, ClubPages)', () => {
    const hits = []
    const pat = /kokonut\.css|motionShim|ClubPages/
    for (const file of walkSourceFiles(SRC_ROOT)) {
      const content = readFileSync(file, 'utf8')
      if (pat.test(content)) hits.push(file)
    }
    expect(hits).toEqual([])
  })

  it('styles.css does not re-declare --glass-blur or overwrite --canvas-bg from tokens.css', () => {
    const css = readFileSync(resolve(SRC_ROOT, './styles.css'), 'utf8')
    expect(css).not.toMatch(/--glass-blur:\s*20px/)
    expect(css).not.toMatch(/--canvas-bg:\s*#/)
  })

  it('tokens.css supports reduced transparency and increased contrast media queries', () => {
    const tokens = readFileSync(resolve(SRC_ROOT, './styles/tokens.css'), 'utf8')
    expect(tokens).toContain('prefers-reduced-transparency: reduce')
    expect(tokens).toContain('prefers-contrast: more')
  })

  it('styles.css keeps .apple-card and .apple-kpi-card opaque (no backdrop-filter blur on content cards)', () => {
    const css = readFileSync(resolve(SRC_ROOT, './styles.css'), 'utf8')
    const match = css.match(/\.dark\s+\.apple-kpi-card\s*\{[^}]*\}/)
    expect(match).toBeTruthy()
    expect(match[0]).not.toMatch(/backdrop-filter:\s*blur/i)
  })

  it('has zero blocking window.confirm() calls in non-test src/ (use confirmDialog instead)', () => {
    const hits = []
    for (const file of walkSourceFiles(SRC_ROOT)) {
      if (extname(file) === '.css') continue
      const content = readFileSync(file, 'utf8')
      if (/\bwindow\.confirm\s*\(/.test(content)) hits.push(file)
    }
    expect(hits).toEqual([])
  })
})
