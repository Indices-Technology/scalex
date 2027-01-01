/**
 * A story as a picture: its headline, two bars that start at zero, the source, and where to read more.
 * Belongs to no client: the caller sends its own web address and colour. Drawn as SVG, returned as PNG.
 */
import type { Story } from './stories'

/** 4:5 for feeds and WhatsApp; wide for the preview a pasted link shows. */
export const CARD_SHAPES = { post: { w: 1080, h: 1350, title: 92, pad: 84 }, link: { w: 1200, h: 630, title: 58, pad: 64 } }
export type CardShape = keyof typeof CARD_SHAPES
export interface CardLook {
  shape: CardShape
  /** Printed at the bottom: 'example.com/prices'. */
  site?: string
  /** '#D1452F' */
  accent?: string
}

const INK = '#1C1917'
const SOFT = '#57534E'
const PAPER = '#FAF8F4'
const PLAIN_BAR = '#C9C3B8'
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const words = (x: number, y: number, size: number, text: string, o: { bold?: boolean; fill?: string; end?: boolean } = {}) =>
  `<text x="${x}" y="${y}" font-family="Archivo" font-size="${size}" font-weight="${o.bold ? 800 : 500}" fill="${o.fill ?? INK}"${o.end ? ' text-anchor="end"' : ''}>${esc(text)}</text>`

/** `fonts` are file paths: the drawing library can't take them from memory. */
export async function drawCard(s: Pick<Story, 'title' | 'bars' | 'about'>, source: string, look: CardLook, fonts: string[]): Promise<Buffer> {
  // Loaded here so a server that can't run it loses only the pictures.
  const { Resvg } = await import('@resvg/resvg-js')
  const font = { loadSystemFonts: false, fontFiles: fonts, defaultFontFamily: 'Archivo' }
  const { w, h, pad, ...shape } = CARD_SHAPES[look.shape]
  const svg = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`
  const width = (text: string, size: number, bold = false) => new Resvg(svg(words(0, size, size, text, { bold })), { font }).getBBox()?.width ?? 0
  const room = w - pad * 2

  const wrap = (text: string, size: number) => {
    const lines: string[] = []
    for (const word of text.split(' ')) {
      const longer = lines.length ? `${lines.at(-1)} ${word}` : word
      if (lines.length && width(longer, size, true) <= room) lines[lines.length - 1] = longer
      else lines.push(word)
    }
    return lines
  }
  const wide = look.shape === 'link'
  let size = shape.title
  let title = wrap(s.title, size)
  while (title.length > (wide ? 2 : 4) && size > 40) title = wrap(s.title, (size -= 6))

  const out = [`<rect width="${w}" height="${h}" fill="${PAPER}"/>`]
  let y = pad + size * 0.8
  for (const line of title) {
    out.push(words(pad, y, size, line, { bold: true }))
    y += size * 1.12
  }
  const foot = h - pad
  const [label, value, thick] = wide ? [28, 44, 34] : [38, 72, 84]
  if (s.bars) {
    const most = Math.max(...s.bars.map((b) => b.value))
    const row = label + 24 + thick + (wide ? 34 : 72)
    // The bars sit in the middle of what the headline leaves free.
    y += Math.max(0, (foot - label * 3 - y - row * s.bars.length - (value - label)) / 2)
    s.bars.forEach((b, i) => {
      const base = y + value * 0.8
      // A long label gets smaller rather than run into its amount.
      const space = room - width(b.text, value, true) - 24
      const fit = Math.min(label, Math.floor((label * space) / width(b.label, label)))
      out.push(words(pad, base, fit, b.label, { fill: SOFT }), words(w - pad, base, value, b.text, { bold: true, end: true }))
      const last = i === s.bars!.length - 1
      out.push(`<rect x="${pad}" y="${base + 22}" width="${Math.max(6, (room * b.value) / most)}" height="${thick}" rx="4" fill="${last ? (look.accent ?? INK) : PLAIN_BAR}"/>`)
      y += row + (value - label) * 0.5
    })
  }
  const small = wide ? 22 : 28
  const under = wide ? [`${s.about}. ${source}`] : [s.about, source]
  const lines = under.length - 1 + (look.site && !wide ? 1 : 0)
  const free = room - (wide && look.site ? width(look.site, small, true) + 24 : 0)
  under.forEach((line, i) => out.push(words(pad, foot - (lines - i) * small * 1.5, Math.min(small, Math.floor((small * free) / width(line, small))), line, { fill: SOFT })))
  if (look.site) out.push(words(wide ? w - pad : pad, foot, small, look.site, { bold: true, end: wide }))
  return Buffer.from(new Resvg(svg(out.join('')), { font }).render().asPng())
}
