import type { GameView } from './game'
import type { Lang, Translate } from './i18n'

export function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = Object.assign(document.createElement('a'), { href: url, download: filename })
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
}

const sans = '"DM Sans Variable", "Hiragino Sans", "Noto Sans CJK JP", sans-serif'
const serif = '"Fraunces Variable", "Yu Mincho", "Noto Serif CJK JP", serif'

function lineWrap(ctx: CanvasRenderingContext2D, text: string, width: number, lang: Lang): string[] {
  const segments = 'Segmenter' in Intl
    ? [...new Intl.Segmenter(lang, { granularity: 'word' }).segment(text)].map(x => x.segment)
    : text.split(/(\s+)/u)
  const lines: string[] = []
  let line = ''
  for (const segment of segments) {
    if (line && ctx.measureText(line + segment).width > width) {
      lines.push(line.trimEnd())
      line = ''
    }
    if (ctx.measureText(segment).width <= width) {
      line += line ? segment : segment.trimStart()
      continue
    }
    for (const glyph of segment) {
      if (ctx.measureText(line + glyph).width > width) {
        lines.push(line)
        line = ''
      }
      line += glyph
    }
  }
  if (line) lines.push(line.trimEnd())
  return lines
}

export async function drawKeepsake(view: GameView, t: Translate, lang: Lang): Promise<Blob> {
  await document.fonts.ready
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas')
  const quotes = view.quotes ?? []
  const width = 1200
  ctx.font = `530 43px ${serif}`
  const lines = quotes.map(q => lineWrap(ctx, `“${q.text}”`, 940, lang))
  const quoteHeight = lines.reduce((height, list) => height + list.length * 56 + 92, 0)
  const rankRows = Math.ceil(view.ranks.length / 2)
  canvas.width = width
  canvas.height = 390 + Math.max(quoteHeight, 75) + rankRows * 54
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, canvas.height)
  ctx.fillStyle = '#232538'
  ctx.fillRect(0, 0, width, 204)
  ctx.fillStyle = '#ffffff'
  ctx.font = `650 62px ${serif}`
  ctx.fillText(t('keepsake'), 82, 134, 1040)
  ctx.fillStyle = '#efbd62'
  ctx.font = `750 24px ${sans}`
  ctx.fillText('ZABUTON   /   ' + t('keepsakeSub'), 86, 59)
  ctx.strokeStyle = '#d2d9e4'
  ctx.lineWidth = 2
  ctx.strokeRect(39, 225, width - 78, canvas.height - 261)
  let y = 290
  quotes.forEach((quote, i) => {
    ctx.fillStyle = '#282438'
    ctx.font = `530 43px ${serif}`
    for (const line of lines[i]) {
      ctx.fillText(line, 96, y)
      y += 56
    }
    ctx.fillStyle = '#a43d28'
    ctx.font = `750 27px ${sans}`
    ctx.fillText(quote.author, 100, y - 5, 1000)
    y += 48
    ctx.beginPath()
    ctx.moveTo(95, y - 25)
    ctx.lineTo(1105, y - 25)
    ctx.stroke()
    y += 44
  })
  if (quotes.length === 0) y += 75
  ctx.fillStyle = '#282438'
  ctx.font = `750 27px ${sans}`
  ctx.fillText(t('final'), 100, y - 10)
  y += 52
  view.ranks.forEach((rank, i) => {
    const col = i % 2
    const row = Math.floor(i / 2)
    const x = 100 + col * 520
    ctx.font = `620 27px ${sans}`
    ctx.fillText(`${rank.place}.  ${rank.name}`, x, y + row * 54, 360)
    ctx.textAlign = 'right'
    ctx.fillText(String(rank.score), x + 445, y + row * 54)
    ctx.textAlign = 'left'
  })
  ctx.fillStyle = '#505b70'
  ctx.font = `600 21px ${sans}`
  ctx.fillText('Made for Merry Shipmas 2026   ·   v1.1.0', 98, canvas.height - 59)
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('png')), 'image/png'))
}
