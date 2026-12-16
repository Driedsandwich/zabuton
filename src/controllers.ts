import {
  ANSWER_LIMIT, castVote, current, joinPlayer, MAX_GUESTS, NAME_LIMIT, randomId, reroll,
  submitAnswers, tick, validGuestId, viewOf, type GameView, type Room,
} from './game'
import { voteAsBots } from './demo'
import type { Prompt } from './prompts'
import { guestTransport, hostTransport, reconnectDelay, type ClientMessage, type Link, type ServerMessage } from './wire'

const HEARTBEAT_MS = 3_000
const EXPIRY_MS = 15_000
const storagePrefix = `zabuton:v1:${location.pathname}:`

export function readLocal<T>(key: string): T | undefined {
  try {
    const raw = localStorage.getItem(storagePrefix + key)
    return raw ? JSON.parse(raw) as T : undefined
  } catch { return undefined }
}

export function writeLocal(key: string, value: unknown): boolean {
  try {
    if (value === undefined) localStorage.removeItem(storagePrefix + key)
    else localStorage.setItem(storagePrefix + key, JSON.stringify(value))
    return true
  } catch { return false }
}

function isPrompt(data: unknown): data is Prompt {
  if (!data || typeof data !== 'object') return false
  const candidate = data as Prompt
  return typeof candidate.en === 'string' && typeof candidate.ja === 'string' &&
    candidate.en.length <= 320 && candidate.ja.length <= 320
}

interface Session { link: Link; id?: string; heard: number }

export class HostController {
  private sessions = new Set<Session>()
  private players = new Map<string, Session>()
  private stopTransport: () => void
  private timer: number
  private resumeGrace: number
  private closing = false
  ready = false
  saved = true

  constructor(public room: Room, public demo: boolean, resumed: boolean, private update: () => void) {
    this.resumeGrace = resumed ? Date.now() + 7_000 : 0
    this.stopTransport = hostTransport(room.id, demo, link => this.accept(link), ready => {
      this.ready = ready
      this.update()
    })
    this.timer = window.setInterval(() => {
      const now = Date.now()
      for (const session of this.sessions) {
        if (now - session.heard >= EXPIRY_MS) session.link.close()
      }
      const voted = this.demo && voteAsBots(this.room, now)
      const moved = tick(this.room, now, this.resumeGrace)
      if (voted || moved) this.commit()
    }, 200)
  }

  commit(redraw = true) {
    this.saved = writeLocal(this.demo ? 'host-demo' : 'host-live', this.room)
    for (const session of this.sessions) this.sendView(session)
    if (redraw) this.update()
  }

  private sendView(session: Session) {
    if (session.id) session.link.send({ kind: 'view', view: viewOf(this.room, Date.now(), session.id) })
  }

  private accept(link: Link) {
    if (this.sessions.size >= MAX_GUESTS * 3) {
      link.send({ kind: 'error', code: 'full' })
      link.close()
      return
    }
    const session: Session = { link, heard: Date.now() }
    this.sessions.add(session)
    link.onData = data => this.receive(session, data)
    link.onClose = () => {
      this.sessions.delete(session)
      if (this.closing) return
      const id = session.id
      if (id && this.players.get(id) === session) {
        this.players.delete(id)
        this.room.players[id].online = false
        tick(this.room, Date.now(), this.resumeGrace)
        this.commit()
      }
    }
  }

  private receive(session: Session, data: unknown) {
    if (!data || typeof data !== 'object') return
    const message = data as ClientMessage
    session.heard = Date.now()
    if (message.kind === 'ping') {
      session.link.send({ kind: 'pong' })
      return
    }
    if (message.kind === 'hello' && !session.id && validGuestId(message.id)) {
      session.id = message.id
      // The demo's reserved IDs belong only to the local bots.
      if (!(this.demo && /^([1-4])\1{31}$/.test(message.id))) {
        const player = this.room.players[message.id]
        if (player) {
          joinPlayer(this.room, message.id, player.name)
          this.attach(message.id, session)
          this.commit()
          return
        }
      } else {
        session.link.close()
        return
      }
      this.sendView(session)
      return
    }
    const id = session.id
    if (!id) return
    const fail = (code: Extract<ServerMessage, { kind: 'error' }>['code']) => {
      session.link.send({ kind: 'error', code })
      this.sendView(session)
    }
    if (message.kind === 'join' && typeof message.name === 'string') {
      if (!this.room.players[id] && this.room.phase === 'final') return fail('closed')
      if (!this.room.players[id] && Object.keys(this.room.players).length >= MAX_GUESTS) return fail('full')
      if (!joinPlayer(this.room, id, message.name.slice(0, NAME_LIMIT))) return fail('join')
      this.attach(id, session)
      this.commit()
      return
    }
    if (this.players.get(id) !== session) return
    if (message.kind === 'answer' && Array.isArray(message.answers) && message.answers.length === 3 &&
        message.answers.every(a => typeof a === 'string' && a.length <= ANSWER_LIMIT) &&
        Array.isArray(message.prompts) && message.prompts.length === 3 && message.prompts.every(isPrompt)) {
      if (!submitAnswers(this.room, id, message.answers, message.prompts)) return fail('answer')
      this.commit()
    }
    if (message.kind === 'reroll' && isPrompt(message.previous)) {
      if (!reroll(this.room, id, message.index, message.previous)) return fail('reroll')
      this.commit()
    }
    if (message.kind === 'vote' && message.round === `round-${this.room.rounds.length}`) {
      const round = current(this.room)
      const target = round?.candidates.find(c => this.room.players[c.id].publicId === message.target)
      if (!round || !target || !castVote(this.room, id, round.entry.id, target.id, Date.now())) return fail('vote')
      tick(this.room, Date.now(), this.resumeGrace)
      this.commit()
    }
  }

  private attach(id: string, session: Session) {
    const previous = this.players.get(id)
    this.players.set(id, session)
    if (previous !== session) previous?.link.close()
  }

  close() {
    this.closing = true
    window.clearInterval(this.timer)
    this.stopTransport()
    for (const session of this.sessions) session.link.close()
  }
}

export class GuestController {
  id: string
  view?: GameView
  offset = 0
  status: 'connecting' | 'online' | 'offline' = 'connecting'
  error?: Extract<ServerMessage, { kind: 'error' }>['code']
  pending?: Exclude<ClientMessage, { kind: 'hello' | 'ping' }>
  private link?: Link
  private stopTransport?: () => void
  private tryCount = 0
  private retry?: number
  private timer: number
  private heard = 0
  private openedAt = 0
  private closed = false

  constructor(public roomId: string, public demo: boolean, private update: (previous?: GameView) => void) {
    const key = `guest:${roomId}`
    const existing = readLocal<string>(key)
    this.id = validGuestId(existing) ? existing : randomId()
    writeLocal(key, this.id)
    this.connect()
    this.timer = window.setInterval(() => {
      const now = Date.now()
      if (this.link && now - this.heard < EXPIRY_MS) this.link.send({ kind: 'ping' })
      else if (this.retry === undefined && now - this.openedAt > (this.link ? EXPIRY_MS : 9_000)) this.fail()
    }, HEARTBEAT_MS)
  }

  private connect() {
    this.retry = undefined
    this.openedAt = Date.now()
    this.stopTransport = guestTransport(this.roomId, this.demo, link => {
      this.link = link
      this.heard = Date.now()
      link.onData = data => this.receive(data as ServerMessage)
      link.onClose = () => this.fail()
      link.send({ kind: 'hello', id: this.id })
    }, () => this.fail())
  }

  private fail() {
    if (this.closed || this.retry !== undefined) return
    this.retry = window.setTimeout(() => this.connect(), reconnectDelay(this.tryCount++))
    this.link = undefined
    this.stopTransport?.()
    this.status = 'offline'
    this.update()
  }

  private receive(message: ServerMessage) {
    if (!message) return
    this.heard = Date.now()
    if (message.kind === 'pong') return
    if (message.kind === 'error') {
      this.error = message.code
      this.pending = undefined
      this.update()
      return
    }
    if (message.kind !== 'view') return
    const resumed = this.status !== 'online'
    const previous = this.view
    this.view = message.view
    this.offset = this.view.now - Date.now()
    this.status = 'online'
    this.tryCount = 0
    const pending = this.pending
    if (pending) {
      const { view } = this
      const prompt = pending.kind === 'reroll' ? view.me?.prompts[pending.index] : undefined
      if ((pending.kind === 'join' && view.me) ||
          (pending.kind === 'answer' && (view.me?.done || view.phase !== 'lobby')) ||
          (pending.kind === 'reroll' && (!prompt || prompt.en !== pending.previous.en ||
             prompt.ja !== pending.previous.ja || view.phase !== 'lobby')) ||
          (pending.kind === 'vote' && (view.round?.sent || view.round?.id !== pending.round || view.phase !== 'voting'))) {
        this.pending = undefined
      } else if (resumed) {
        this.link?.send(pending)
      }
    }
    this.update(previous)
  }

  send(message: NonNullable<GuestController['pending']>) {
    if (this.status !== 'online' || this.pending) return
    this.pending = message
    this.error = undefined
    this.link?.send(message)
    this.update()
  }

  close() {
    this.closed = true
    window.clearTimeout(this.retry)
    window.clearInterval(this.timer)
    this.stopTransport?.()
  }
}
