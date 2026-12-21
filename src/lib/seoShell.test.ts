import { describe, expect, it } from 'vitest'
import { releaseSeoShell } from './seoShell'

describe('releaseSeoShell', () => {
  it('снимает статические title, description, canonical и h1 оболочки', () => {
    document.head.innerHTML = `
      <title data-seo-shell>Home</title>
      <meta data-seo-shell name="description" content="Desc" />
      <link data-seo-shell rel="canonical" href="https://bookingo.ru/" />
      <meta name="theme-color" content="#0A0E17" />
    `
    document.body.innerHTML = '<div id="root"><main data-seo-shell><h1>Home</h1></main></div>'
    releaseSeoShell()
    expect(document.querySelectorAll('[data-seo-shell]')).toHaveLength(0)
    expect(document.head.querySelector('meta[name="theme-color"]')).toBeTruthy()
    expect(document.getElementById('root')).toBeTruthy()
  })
})
