import '@fontsource-variable/fraunces/wght.css'
import '@fontsource-variable/dm-sans/wght.css'
import './style.css'
import QRCode from 'qrcode'
import { GuestController, HostController, readLocal, writeLocal } from './controllers'
import { firstDemoEntry, isBot, populateDemo } from './demo'
import { advance, endGame, makeRoom, MAX_ROUNDS, results, ROUND_MS, skip, startGame, validRoomId, viewOf, type GameView, type Room } from './game'
import { translator, type Key, type Lang } from './i18n'
import { download, drawKeepsake } from './keepsake'
import { decodePack, defaultPack, parsePack, type Pack } from './prompts'
import { finalView, frame, guestView, hostControls, hostLobby, intro, roundStage, settings } from './views'

const app = document.querySelector<HTMLDivElement>('#app')!
const dialog = document.createElement('dialog')
dialog.setAttribute('aria-labelledby', 'dialog-title')
document.body.append(dialog)
const live = document.createElement('div')
live.className = 'sr-only'
live.setAttribute('role', 'status')
document.body.append(live)

const params = new URLSearchParams(location.search)
const guestRoom = params.get('join')
const demo = params.get('demo') === '1'
const hostKey = demo ? 'host-demo' : 'host-live'
const savedLang = readLocal<Lang>('lang')
let lang: Lang = savedLang === 'ja' || savedLang === 'en' ? savedLang : navigator.language.toLowerCase().startsWith('ja') ? 'ja' : 'en'
let t = translator(lang)
let host: HostController | undefined
let guest: GuestController | undefined
let qr = ''
let url = ''
let selected = ''
let nameDraft = ''
const drafts = ['', '', '']
let notice: Key | undefined
let savedRoom = readLocal<Room>(hostKey)
if (savedRoom && !validRoomId(savedRoom.id)) savedRoom = undefined

let initialPack: Pack | undefined
if (!guestRoom && params.has('pack')) {
  try { initialPack = decodePack(params.get('pack')!) } catch { notice = 'packFail' }
}
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
const phaseFor = () => guest?.view?.phase ?? host?.room.phase

function render() {
  document.documentElement.lang = lang
  const previousFocus = document.activeElement as HTMLElement | null
  const keptFocus = previousFocus?.closest('#app') ? previousFocus.dataset.focus ?? previousFocus.dataset.act : undefined
  const editing = previousFocus instanceof HTMLInputElement || previousFocus instanceof HTMLTextAreaElement ? previousFocus : undefined
  const caret = editing?.selectionStart
  const caretEnd = editing?.selectionEnd
  let content: string
  let tag = ''
  let right = ''
  if (guest) {
    content = guestView(guest, lang, t, nameDraft, drafts, selected)
  } else if (guestRoom !== null) {
    content = `<section class="panel phone-card invalid"><h1>Zabuton</h1><p>${t('invalidLink')}</p>
      <a class="btn primary" href="./">${t('home')}</a></section>`
  } else if (host) {
    const view = viewOf(host.room, Date.now())
    tag = host.demo ? t('demo') : t('stage')
    right = `<button class="btn quiet lang host-settings" data-act="settings">${t('settings')}</button>`
    const warning = notice || (!host.saved ? 'storage' : undefined)
    if (view.phase === 'lobby') content = hostLobby(host, view, url, qr, t)
    else if (view.phase === 'final') content = finalView(view, t, false)
    else content = roundStage(view, t, lang)
    if (warning) content = `<p class="notice" role="status">${t(warning)}</p>` + content
    if (view.phase !== 'final') content += hostControls(host.room, view.ready, host.ready, t)
  } else {
    content = intro(t, !!savedRoom, demo, notice ? t(notice) : '')
  }
  app.innerHTML = frame(content, t, lang, guestRoom !== null, tag, right)
  if (keptFocus && !dialog.open) {
    const key = CSS.escape(keptFocus)
    const next = app.querySelector<HTMLElement>(`[data-focus="${key}"], [data-act="${key}"]:not([data-focus])`)
    next?.focus({ preventScroll: true })
    if ((next instanceof HTMLInputElement || next instanceof HTMLTextAreaElement) && caret != null) {
      next.setSelectionRange(caret, caretEnd ?? caret)
    }
  }
  paintClock()
}

function paintClock() {
  const phase = phaseFor()
  if (phase !== 'voting') return
  const hostRound = host?.room.rounds.at(-1)
  const deadline = guest?.view?.round?.deadline ?? hostRound?.deadline
  if (!deadline) return
  const remaining = Math.max(0, deadline - Date.now() - (guest?.offset ?? 0))
  const number = app.querySelector('#time-number')
  const value = String(Math.ceil(remaining / 1000))
  if (number && number.textContent !== value) number.textContent = value
  const ring = app.querySelector<HTMLElement>('.timer-ring')
  if (ring) {
    const dialTime = reducedMotion.matches ? Number(value) * 1000 : remaining
    ring.style.setProperty('--time', `${Math.min(1, dialTime / ROUND_MS)}turn`)
    ring.classList.toggle('low', remaining < 5_000)
  }
}

function startHost(room?: Room) {
  const resumed = !!room
  host?.close()
  if (!room) {
    room = makeRoom(initialPack ?? defaultPack, demo)
    if (demo) populateDemo(room)
  } else {
    for (const player of Object.values(room.players)) player.online = demo && isBot(player.id)
  }
  const joinURL = new URL(location.href)
  joinURL.search = ''
  joinURL.hash = ''
  joinURL.searchParams.set('join', room.id)
  if (demo) joinURL.searchParams.set('demo', '1')
  url = joinURL.href
  qr = ''
  const hostURL = new URL(location.href)
  hostURL.searchParams.set('stage', '1')
  hostURL.searchParams.delete('pack')
  history.replaceState(null, '', hostURL)
  host = new HostController(room, demo, resumed, render)
  host.commit()
  void QRCode.toDataURL(url, { width: 400, margin: 4, errorCorrectionLevel: 'M', color: { dark: '#282438', light: '#ffffff' } })
    .then(data => {
      if (url !== joinURL.href) return
      qr = data
      render()
    })
    .catch(() => { live.textContent = t('copyFail') })
}

function guestChanged(previous?: GameView) {
  const view = guest?.view
  if (view?.round?.id !== previous?.round?.id && previous) selected = ''
  if (view?.me && previous?.me) {
    for (const [i, prompt] of view.me.prompts.entries()) {
      if (prompt.en !== previous.me.prompts[i]?.en || prompt.ja !== previous.me.prompts[i]?.ja) drafts[i] = ''
    }
  }
  render()
  if (previous && view && (view.phase !== previous.phase || !!view.me !== !!previous.me)) {
    const h1 = app.querySelector('h1')
    if (h1) {
      h1.tabIndex = -1
      h1.focus({ preventScroll: true })
    }
    window.scrollTo(0, 0)
  }
}

function confirmDialog(kind: 'end' | 'new') {
  const end = kind === 'end'
  dialog.innerHTML = `<h2 id="dialog-title">${t(end ? 'endTitle' : 'replaceRoom')}</h2>
    <p>${t(end ? 'endBody' : 'replaceRoomBody')}</p><div class="dialog-actions">
      <button class="btn quiet" data-act="closeDialog" autofocus>${t('cancel')}</button>
      <button class="btn primary" data-act="${end ? 'confirmEnd' : 'confirmNew'}">${t(end ? 'end' : 'newRoom')}</button>
    </div>`
  dialog.showModal()
}

function applyPack(reset: boolean) {
  if (!host) return
  const status = dialog.querySelector('#settings-status')!
  const field = dialog.querySelector<HTMLTextAreaElement>('#pack-input')!
  try {
    host.room.pack = reset ? defaultPack : parsePack(field.value)
    if (reset) field.value = ''
    status.textContent = t('packDone')
    host.commit()
  } catch { status.textContent = t('packFail') }
}

function progress(action: string) {
  if (!host) return
  const now = Date.now()
  if (action === 'start') {
    if (!host.ready || !startGame(host.room, now, Math.random, demo ? firstDemoEntry : undefined)) return
  } else if (action === 'next') advance(host.room, now)
  else if (action === 'skip') skip(host.room, now)
  host.commit()
}

async function doDownload(asImage: boolean, source: HTMLElement) {
  const view = guest?.view ?? (host && viewOf(host.room, Date.now()))
  if (!view || view.phase !== 'final') return
  source.setAttribute('aria-busy', 'true')
  try {
    if (asImage) download(await drawKeepsake(view, t, lang), `zabuton-${view.code.toLowerCase()}.png`)
    else if (host) {
      const json = JSON.stringify(results(host.room), null, 2)
      download(new Blob([json], { type: 'application/json' }), `zabuton-${view.code.toLowerCase()}.json`)
    }
  } catch { live.textContent = t('downloadError') }
  finally { source.removeAttribute('aria-busy') }
}

document.addEventListener('click', e => {
  const button = (e.target as Element).closest<HTMLElement>('button[data-act]')
  if (!button) return
  const action = button.dataset.act
  switch (action) {
    case 'lang':
      lang = lang === 'en' ? 'ja' : 'en'
      t = translator(lang)
      writeLocal('lang', lang)
      render()
      return
    case 'create': startHost(); return
    case 'resume': startHost(savedRoom); return
    case 'new': confirmDialog('new'); return
    case 'end': confirmDialog('end'); return
    case 'closeDialog': dialog.close(); return
    case 'confirmNew':
      dialog.close()
      notice = undefined
      startHost()
      return
    case 'confirmEnd':
      dialog.close()
      if (host) {
        endGame(host.room)
        host.commit()
      }
      return
    case 'start': case 'next': case 'skip':
      progress(action)
      return
    case 'settings':
      if (host) {
        dialog.innerHTML = settings(host.room, t)
        dialog.showModal()
      }
      return
    case 'packReset': case 'packApply':
      applyPack(action === 'packReset')
      return
    case 'copy':
      void navigator.clipboard?.writeText(url).then(() => { live.textContent = t('copied'); button.textContent = t('copied') })
        .catch(() => { live.textContent = t('copyFail'); button.textContent = t('copyFail') })
      if (!navigator.clipboard) { live.textContent = t('copyFail'); button.textContent = t('copyFail') }
      return
    case 'reroll': {
      const index = Number(button.dataset.index)
      const previous = guest?.view?.me?.prompts[index]
      if (previous) guest?.send({ kind: 'reroll', index, previous })
      return
    }
    case 'candidate':
      selected = button.dataset.value ?? ''
      render()
      return
    case 'sendVote':
      if (guest?.view?.round && selected) guest.send({ kind: 'vote', round: guest.view.round.id, target: selected })
      return
    case 'save': case 'export':
      if (!button.hasAttribute('aria-busy')) void doDownload(action === 'save', button)
  }
})

app.addEventListener('input', e => {
  const input = e.target as HTMLInputElement | HTMLTextAreaElement
  if (input.name === 'nickname') nameDraft = input.value
  if (input.name.startsWith('answer-')) drafts[Number(input.name.slice(7))] = input.value
})

app.addEventListener('change', e => {
  const input = e.target as HTMLInputElement
  if (!host) return
  if (input.dataset.act === 'auto') host.room.options.auto = input.checked
  else if (input.dataset.act === 'limit') {
    const limit = Math.min(MAX_ROUNDS, Math.max(1, Math.round(input.valueAsNumber)))
    if (Number.isFinite(limit)) host.room.options.limit = limit
    input.value = String(host.room.options.limit)
  } else return
  host.commit(false)
})

app.addEventListener('submit', e => {
  e.preventDefault()
  const form = e.target as HTMLFormElement
  if (form.dataset.form === 'join') guest?.send({ kind: 'join', name: nameDraft })
  if (form.dataset.form === 'answer' && guest?.view?.me) {
    guest.send({ kind: 'answer', answers: [...drafts], prompts: guest.view.me.prompts })
  }
})

document.addEventListener('keydown', e => {
  if (!host || dialog.open || e.altKey || e.ctrlKey || e.metaKey || e.repeat ||
      (e.target as HTMLElement).closest('input, textarea, button, a, select, [contenteditable]')) return
  if (e.code === 'Space' && host.room.phase !== 'final') {
    e.preventDefault()
    progress(host.room.phase === 'lobby' ? 'start' : 'next')
  }
  if (e.key.toLowerCase() === 's' && host.room.phase === 'voting') progress('skip')
  if (e.key.toLowerCase() === 'e' && ['voting', 'reveal'].includes(host.room.phase)) confirmDialog('end')
})

if (guestRoom !== null && validRoomId(guestRoom)) {
  guest = new GuestController(guestRoom, demo, guestChanged)
} else if (guestRoom === null && (demo || params.get('stage') === '1')) {
  startHost(initialPack ? undefined : savedRoom)
}
render()
window.setInterval(paintClock, 100)
window.addEventListener('pagehide', () => {
  guest?.close()
  host?.close()
})
window.addEventListener('pageshow', event => { if (event.persisted) location.reload() })
