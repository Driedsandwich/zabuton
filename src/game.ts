import type { Pack, Prompt } from './prompts'

export const ROUND_MS = 20_000
export const REVEAL_MS = 8_000
export const MAX_GUESTS = 30
export const MAX_ROUNDS = MAX_GUESTS * 3
export const ANSWER_LIMIT = 140
export const NAME_LIMIT = 20
export const MIN_READY = 3

export interface Player {
  id: string
  publicId: string
  name: string
  online: boolean
  prompts: Prompt[]
  answers: string[]
  score: number
}
export interface Entry { id: string; authorId: string; prompt: Prompt; text: string }
export interface Candidate { id: string; name: string; letter: string }
interface Vote { targetId: string; elapsedMs: number; points: number }
export interface Round {
  entry: Entry
  candidates: Candidate[]
  start: number
  deadline: number
  revealAt: number
  votes: Record<string, Vote>
  eligible: string[]
  status: 'voting' | 'revealed' | 'skipped'
  authorPoints: number
}
export interface Room {
  id: string
  code: string
  pack: Pack
  options: { limit: number; auto: boolean }
  phase: 'lobby' | 'voting' | 'reveal' | 'final'
  players: Record<string, Player>
  deck: Entry[]
  rounds: Round[]
}
export interface Rank { id: string; name: string; score: number; place: number }
export interface Quote { text: string; author: string }
export const current = (room: Room) => room.rounds.at(-1)
export const validGuestId = (id: unknown): id is string => typeof id === 'string' && /^[a-f0-9]{32}$/.test(id)
export const validRoomId = (id: string) => /^zabuton-[A-Z]{4}-[a-f0-9]{16}$/.test(id)

export function randomId(bytes = 16) {
  return Array.from(crypto.getRandomValues(new Uint8Array(bytes)), n => n.toString(16).padStart(2, '0')).join('')
}

export function makeRoom(pack: Pack, demo = false): Room {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
  const code = demo ? 'MISO' : Array.from(crypto.getRandomValues(new Uint8Array(4)), n => alphabet[n % alphabet.length]).join('')
  return {
    id: `zabuton-${code}-${randomId(8)}`, code, pack, options: { limit: 12, auto: true },
    phase: 'lobby', players: {}, deck: [], rounds: [],
  }
}

export function shuffle<T>(items: readonly T[], random = Math.random): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

const samePrompt = (a: Prompt, b: Prompt) => a.en === b.en && a.ja === b.ja
const normalize = (value: string) => value.normalize('NFKC').toLowerCase()

export function joinPlayer(room: Room, id: string, rawName: string): Player | undefined {
  if (!validGuestId(id)) return
  const existing = room.players[id]
  if (existing) {
    existing.online = true
    if (room.phase === 'voting') addEligible(room, id)
    return existing
  }
  if (room.phase === 'final' || Object.keys(room.players).length >= MAX_GUESTS) return
  const base = rawName.trim().replace(/[\s\p{Cc}\u202a-\u202e\u2066-\u2069]+/gu, ' ').trim().slice(0, NAME_LIMIT)
  if (!base) return
  let name = base
  const names = new Set(Object.values(room.players).map(p => normalize(p.name)))
  for (let n = 2; names.has(normalize(name)); n++) {
    const suffix = ` (${n})`
    name = base.slice(0, NAME_LIMIT - suffix.length).trimEnd() + suffix
  }
  const prompts = room.phase === 'lobby' ? shuffle(room.pack.prompts).slice(0, 3) : []
  const player = room.players[id] = { id, publicId: randomId(), name, online: true, score: 0, answers: [], prompts }
  if (room.phase === 'voting') addEligible(room, id)
  return player
}

function addEligible(room: Room, id: string) {
  const round = current(room)!
  if (round.entry.authorId !== id && !round.eligible.includes(id)) round.eligible.push(id)
}

export function reroll(room: Room, id: string, index: number, previous: Prompt): boolean {
  const player = room.players[id]
  if (room.phase !== 'lobby' || !player || player.answers.length || !Number.isInteger(index) ||
      !player.prompts[index] || !samePrompt(player.prompts[index], previous)) return false
  const choices = room.pack.prompts.filter(prompt => !player.prompts.some(p => samePrompt(prompt, p)))
  if (!choices.length) return false
  player.prompts[index] = choices[Math.floor(Math.random() * choices.length)]
  return true
}

export function submitAnswers(room: Room, id: string, values: string[], prompts: Prompt[]): boolean {
  const player = room.players[id]
  if (room.phase !== 'lobby' || !player || player.answers.length || values.length !== 3 ||
      prompts.length !== 3 || !prompts.every((p, i) => samePrompt(p, player.prompts[i]))) return false
  const answers = values.map(v => v.trim())
  if (answers.some(v => !v || v.length > ANSWER_LIMIT)) return false
  player.answers = answers
  return true
}

export function spreadEntries(players: Player[], limit: number, random = Math.random, firstEntry?: string): Entry[] {
  const groups = shuffle(players.filter(p => p.answers.length === 3), random).map(player =>
    shuffle(player.answers.map((text, i) => ({
      id: `${player.id}-${i}`, authorId: player.id, text, prompt: player.prompts[i],
    })), random),
  )
  const preferredGroup = groups.findIndex(group => group.some(entry => entry.id === firstEntry))
  if (preferredGroup >= 0) {
    const group = groups[preferredGroup]
    const preferred = group.findIndex(entry => entry.id === firstEntry)
    ;[group[0], group[preferred]] = [group[preferred], group[0]]
    ;[groups[0], groups[preferredGroup]] = [group, groups[0]]
  }
  const result: Entry[] = []
  for (let pass = 0; pass < 3; pass++) {
    for (const group of groups) {
      if (result.length >= limit) return result
      result.push(group[pass])
    }
  }
  return result
}

export const ready = (room: Room) => Object.values(room.players).filter(p => p.answers.length === 3).length
export const letter = (i: number) => i < 26 ? String.fromCharCode(65 + i) : 'A' + String.fromCharCode(65 + i - 26)

export function startGame(room: Room, now: number, rng = Math.random, firstEntry?: string): boolean {
  if (room.phase !== 'lobby' || ready(room) < MIN_READY) return false
  room.deck = spreadEntries(Object.values(room.players), room.options.limit, rng, firstEntry)
  openRound(room, now, rng)
  return true
}

function openRound(room: Room, now: number, rng = Math.random) {
  const entry = room.deck[room.rounds.length]
  if (!entry) {
    room.phase = 'final'
    return
  }
  const players = Object.values(room.players)
  const candidates = shuffle(players.filter(p => p.answers.length === 3), rng)
    .map((p, i) => ({ id: p.id, name: p.name, letter: letter(i) }))
  room.rounds.push({
    entry, start: now, deadline: now + ROUND_MS, revealAt: 0, candidates, status: 'voting',
    votes: {}, authorPoints: 0, eligible: players.filter(p => p.online && p.id !== entry.authorId).map(p => p.id),
  })
  room.phase = 'voting'
}

export function castVote(room: Room, id: string, entryId: string, targetId: string, now: number): boolean {
  const round = current(room)
  if (room.phase !== 'voting' || !round || round.entry.id !== entryId || now >= round.deadline ||
      round.entry.authorId === id || !room.players[id]?.online || !round.eligible.includes(id) ||
      round.votes[id] || !round.candidates.some(p => p.id === targetId)) return false
  round.votes[id] = { targetId, elapsedMs: Math.max(0, now - round.start), points: 0 }
  return true
}

export function guessPoints(elapsedMs: number): number {
  return 100 + Math.round(20 * Math.max(0, 1 - Math.max(0, elapsedMs) / ROUND_MS))
}

export function reveal(room: Room, now: number) {
  if (room.phase !== 'voting') return
  const round = current(room)!
  round.status = 'revealed'
  round.revealAt = now
  for (const [id, vote] of Object.entries(round.votes)) {
    if (vote.targetId === round.entry.authorId) {
      vote.points = guessPoints(vote.elapsedMs)
      room.players[id].score += vote.points
    } else {
      round.authorPoints += 50
    }
  }
  room.players[round.entry.authorId].score += round.authorPoints
  room.phase = 'reveal'
}

export function advance(room: Room, now: number) {
  if (room.phase === 'voting') reveal(room, now)
  else if (room.phase === 'reveal') openRound(room, now)
}

export function skip(room: Room, now: number) {
  if (room.phase !== 'voting') return
  current(room)!.status = 'skipped'
  openRound(room, now)
}

export function endGame(room: Room) {
  if (room.phase === 'voting') current(room)!.status = 'skipped'
  if (room.phase !== 'lobby') room.phase = 'final'
}

export function tick(room: Room, now: number, resumeGrace = 0): boolean {
  const round = current(room)
  if (!round) return false
  if (room.phase === 'voting') {
    const online = round.eligible.filter(id => room.players[id].online)
    const finished = online.length > 0 && online.every(id => round.votes[id])
    if (now >= round.deadline || (finished && now >= resumeGrace)) {
      reveal(room, now)
      return true
    }
  }
  if (room.phase === 'reveal' && room.options.auto && now >= round.revealAt + REVEAL_MS) {
    advance(room, now)
    return true
  }
  return false
}

export function ranking(room: Room): Rank[] {
  const sorted = Object.values(room.players).sort((a, b) => b.score - a.score)
  let place = 0
  return sorted.map((p, i) => {
    if (i === 0 || sorted[i - 1].score !== p.score) place = i + 1
    return { id: p.publicId, score: p.score, name: p.name, place }
  })
}

export function keepsake(room: Room): Quote[] {
  const revealed = room.rounds.filter(r => r.status === 'revealed')
    .sort((a, b) => b.authorPoints - a.authorPoints)
  const unique = revealed.filter((r, i) => revealed.findIndex(other => other.entry.authorId === r.entry.authorId) === i)
  return [...unique, ...revealed.filter(r => !unique.includes(r))].slice(0, 3)
    .map(r => ({ text: r.entry.text, author: room.players[r.entry.authorId].name }))
}

export function results(room: Room) {
  const name = (id: string) => room.players[id].name
  const publicId = (id: string) => room.players[id].publicId
  const answerId = (entry: Entry) => entry.id.replace(entry.authorId, publicId(entry.authorId))
  return {
    format: 'zabuton-results-v1',
    roomCode: room.code,
    pack: room.pack.name,
    answers: Object.values(room.players).flatMap(player => player.answers.map((text, i) => ({
      id: `${player.publicId}-${i}`, authorId: player.publicId, author: player.name, prompt: player.prompts[i], text,
    }))),
    rounds: room.rounds.map(round => ({
      answerId: answerId(round.entry), status: round.status, authorId: publicId(round.entry.authorId), author: name(round.entry.authorId),
      authorPoints: round.authorPoints,
      votes: Object.entries(round.votes).map(([voterId, vote]) => ({
        voterId: publicId(voterId), voter: name(voterId), guessedId: publicId(vote.targetId), guessedAuthor: name(vote.targetId),
        correct: vote.targetId === round.entry.authorId, elapsedMs: vote.elapsedMs, points: vote.points,
      })),
    })),
    scores: ranking(room),
    keepsake: keepsake(room),
  }
}

export interface GameView {
  phase: Room['phase']
  code: string
  now: number
  total: number
  ready: number
  connected: number
  ranks: Rank[]
  quotes?: Quote[]
  round?: {
    id: string
    prompt: Prompt
    text: string
    candidates: Candidate[]
    number: number
    deadline: number
    revealAt: number
    voted: number
    eligible: number
    mine: boolean
    sent?: string
    author?: Candidate
    correct?: Rank[]
    authorPoints?: number
  }
  me?: { name: string; prompts: Prompt[]; done: boolean; score: number }
}

export function viewOf(room: Room, now: number, guestId?: string): GameView {
  const players = Object.values(room.players)
  const view: GameView = {
    phase: room.phase, code: room.code, now, total: room.deck.length, ready: ready(room),
    connected: players.filter(p => p.online).length, ranks: ranking(room),
  }
  const me = guestId && room.players[guestId]
  if (guestId && !me) return { ...view, ranks: [] }
  if (me) view.me = { name: me.name, prompts: me.prompts, done: !!me.answers.length, score: me.score }
  if (room.phase === 'final') view.quotes = keepsake(room)
  const round = current(room)
  if (round && (room.phase === 'voting' || room.phase === 'reveal')) {
    const candidates = round.candidates.map(c => ({ ...c, id: room.players[c.id].publicId }))
    const votedFor = guestId ? round.votes[guestId]?.targetId : undefined
    const eligible = round.eligible.filter(id => room.players[id].online || round.votes[id])
    view.round = {
      id: `round-${room.rounds.length}`, prompt: round.entry.prompt, text: round.entry.text, candidates,
      number: room.rounds.length, deadline: round.deadline, revealAt: round.revealAt,
      voted: Object.keys(round.votes).length, eligible: eligible.length, mine: guestId === round.entry.authorId,
      sent: votedFor && room.players[votedFor].publicId,
    }
    if (room.phase === 'reveal') {
      view.round.author = candidates.find(p => p.id === room.players[round.entry.authorId].publicId)
      const correctIds = new Set(Object.keys(round.votes).filter(id => round.votes[id].points).map(id => room.players[id].publicId))
      view.round.correct = view.ranks.filter(r => correctIds.has(r.id))
      view.round.authorPoints = round.authorPoints
    }
  }
  return view
}
