/** Check the built Pages site as published: exact files, static share tags, WebGL start and one run to the first fold. */
import { deepEqual, equal, match, ok } from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { Run, tick } from '../src/race.js'

const root = fileURLToPath(new URL('..', import.meta.url))
const dist = join(root, 'dist')
const base = '/pip-and-pigment/'
const site = `https://linuskon.github.io${base}`
const cover = `${site}cover.jpg`
const software = process.argv.includes('--software')

const licence = /^(?:(?:third[-_]party[-_])?licen[cs]es?(?:\.(?:md|txt))?|\.vite\/license\.md)$/i
const allowed = name => name === 'index.html' || name === 'cover.jpg' || name === 'favicon.svg'
  || licence.test(name) || /^assets\/[\w.-]+-[\w-]{8}\.(?:js|css)$/.test(name)

async function files(dir) {
  const names = []
  for (const entry of await readdir(dir, { withFileTypes: true, recursive: true })) {
    const name = relative(dist, join(entry.parentPath, entry.name)).replaceAll('\\', '/')
    if (entry.isDirectory()) continue
    ok(entry.isFile(), `Not a regular file: ${name}`)
    names.push(name)
  }
  return names.sort()
}

/** Only the page, its cover, hashed bundles and optional icon and licence notice are public. */
async function checkDist() {
  const names = await files(dist)
  const extra = names.filter(name => !allowed(name))
  deepEqual(extra, [], 'Unexpected files in dist')
  ok(names.includes('index.html') && names.includes('cover.jpg'), 'dist needs index.html and cover.jpg')
  ok(names.some(name => name.endsWith('.js')), 'dist has no JavaScript bundle')
  ok(names.filter(name => licence.test(name)).length <= 1, 'More than one licence notice')
  for (const name of names.filter(name => /\.(?:html|js|css|svg|md|txt)$/.test(name))) {
    const text = await readFile(join(dist, name), 'utf8')
    ok(!/sourceMappingURL=|\/Users\/|\/home\/runner\//.test(text), `Source map or local path in ${name}`)
    ok(!/\bBearer\s|\bghp_|\bgithub_pat_|\bgh[osu]_\w{20}|CLOUDFLARE_API|CF_API_TOKEN|api[_-]?token/i.test(text),
      `Credential-like text in ${name}`)
    ok(!/workers\.dev|(?:127\.0\.0\.1|localhost):8787/.test(text), `Worker address in ${name}`)
  }
  return names
}

/** Width and height from the first JPEG frame header. */
function jpegSize(bytes) {
  ok(bytes[0] === 0xff && bytes[1] === 0xd8, 'cover.jpg is not a JPEG')
  let i = 2
  while (i + 9 < bytes.length) {
    equal(bytes[i], 0xff, 'Broken JPEG marker')
    const marker = bytes[i + 1]
    if (marker === 0xff) { i++; continue }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue }
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker))
      return [bytes.readUInt16BE(i + 7), bytes.readUInt16BE(i + 5)]
    i += 2 + bytes.readUInt16BE(i + 2)
  }
  throw new Error('cover.jpg has no frame header')
}

/** Parse the served HTML without running the game. Fetch the cover outside the page. */
async function checkShare(page, html, url) {
  const head = await page.evaluate(source => {
    const doc = new DOMParser().parseFromString(source, 'text/html')
    return Array.from(doc.head.querySelectorAll('meta,link[rel="canonical"]'), node =>
      [node.getAttribute('property') || node.getAttribute('name') || node.rel, node.content ?? node.getAttribute('href')])
  }, html)
  const all = key => head.filter(([name]) => name === key).map(([, value]) => value)
  const tag = key => {
    const values = all(key)
    equal(values.length, 1, `Exactly one ${key}`)
    return values[0]
  }
  const optional = (key, value) => { if (all(key).length) equal(tag(key), value, key) }
  match(tag('og:title'), /Pip & Pigment/)
  equal(tag('og:locale'), 'en_US')
  ok(tag('og:description').trim(), 'Empty og:description')
  equal(tag('og:image'), cover)
  equal(tag('twitter:card'), 'summary_large_image')
  optional('og:image:type', 'image/jpeg')
  optional('og:image:width', '1200')
  optional('og:image:height', '630')
  optional('twitter:image', cover)
  optional('og:url', site)
  optional('canonical', site)
  const bytes = await readFile(join(dist, 'cover.jpg'))
  ok(bytes.length < 5_000_000, 'cover.jpg is too large for link previews')
  deepEqual(jpegSize(bytes), [1200, 630], 'cover.jpg size')
  const response = await fetch(new URL('cover.jpg', url))
  equal(response.status, 200)
  equal(response.headers.get('content-type'), 'image/jpeg')
  ok(bytes.equals(Buffer.from(await response.arrayBuffer())), 'Served cover differs from dist')
}

/** The game's own simulation without input: the first fold ends the run at this whole metre. */
function firstFold() {
  const run = new Run()
  while (!run.impact && run.seconds < 10) run.advance(tick)
  equal(run.impact?.kind, 'fold', 'The first obstacle is no longer a fold')
  return Math.floor(run.s)
}

async function play(url) {
  const meters = firstFold()
  const browser = await chromium.launch({ channel: 'chrome', headless: true,
    args: software ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] :
      process.platform==='darwin' ? ['--enable-gpu', '--use-angle=metal'] : [] })
  // GPU-less runners use the game's touch profile, including its smaller shadow atlas.
  const page = await browser.newPage(software
    ? { viewport: { width: 390, height: 300 }, hasTouch: true }
    : { viewport: { width: 1280, height: 720 } })
  page.setDefaultTimeout(software ? 90000 : 30000)
  const errors = [], requests = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    const text = message.text()
    if (message.type() === 'error' || /GL_INVALID|CONTEXT_LOST|context lost|shader error|failed to compile/i.test(text))
      errors.push(`Console: ${text.slice(0, 400)}`)
  })
  page.on('request', request => requests.push(request.url()))
  page.on('response', response => { if (response.status() >= 400) errors.push(`${response.status()}: ${response.url()}`) })
  await page.route(() => true, route => {
    const request = route.request()
    const href = request.url()
    if (href.startsWith(url) && request.method()==='GET' && allowed(href.slice(url.length) || 'index.html')) return route.continue()
    errors.push(`Unexpected request: ${request.method()} ${href}`)
    return route.abort('blockedbyclient')
  })
  try {
    const response = await page.goto(url)
    equal(response.status(), 200)
    await checkShare(page, await response.text(), url)
    await page.locator('#play:enabled').waitFor({ timeout: software ? 360000 : 120000 })
    equal(await page.locator('body').getAttribute('data-phase'), 'ready')
    match(await page.title(), /Pip & Pigment/)
    equal(await page.locator('html').getAttribute('lang'), 'en')
    equal(await page.locator('#play').innerText(), 'Start run')
    const renderer = await page.locator('canvas').first().evaluate(canvas => {
      const gl = canvas.getContext('webgl2')
      const info = gl?.getExtension('WEBGL_debug_renderer_info')
      return gl && !gl.isContextLost() ? String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : ''
    })
    ok(renderer, 'No live WebGL 2 context')
    if (software) match(renderer, /SwiftShader/i, 'CI must render with SwiftShader')
    await page.locator('#play').click()
    // The full-screen game is fixed-position; the body itself has no layout height.
    await page.locator('body[data-phase=run]').waitFor({ state: 'attached' })
    await page.locator('body[data-phase=end]').waitFor({ state: 'attached', timeout: software ? 240000 : 90000 })
    match(await page.locator('#distance').innerText(), new RegExp(`(?:^|\\D)${meters}(?:\\D|$)`), 'Run did not end on the first fold')
    equal(await page.locator('#play').innerText(), 'Run again')
    equal(await page.locator('#reason').innerText(), 'Jump over the red paint ridge.')
    ok(!requests.some(href => new URL(href).pathname === `${base}cover.jpg`), 'The game requested the share cover')
    equal(await page.locator('#ranking, #board').count(), 0)
    equal(await page.locator('#highLabel').innerText(), 'Local best')
    equal(await page.locator('#high b').innerText(), `${meters} m`)
    equal(await page.locator('#verdict').innerText(), 'New best!')
    await page.locator('#menu').click()
    equal(await page.locator('body').getAttribute('data-phase'), 'ready')
    equal(await page.locator('#high b').innerText(), `${meters} m`)
    deepEqual(errors, [])
    console.log(`Chrome ${browser.version()} · ${renderer} · local best ${meters} m · static files only`)
  } catch (error) {
    const shot = join(tmpdir(), 'pip-and-pigment-check-failure.png')
    await page.screenshot({ path: shot }).then(() => console.error(`Screenshot: ${shot}`), () => undefined)
    console.error(errors)
    throw error
  } finally {
    await browser.close()
  }
}

const names = await checkDist()
console.log(`dist: ${names.length} allowed files (${names.join(', ')})`)
const server = await preview({ root, configFile: false, publicDir: false, appType: 'mpa', base,
  logLevel: 'warn', build: { outDir: dist }, preview: { host: '127.0.0.1', port: 0, open: false } })
try {
  await play(`http://127.0.0.1:${server.httpServer.address().port}${base}`)
} finally {
  await server.close()
}
