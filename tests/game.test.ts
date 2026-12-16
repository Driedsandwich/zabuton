import { describe, expect, it } from 'vitest'
import {
  advance, castVote, current, guessPoints, joinPlayer, keepsake, letter, makeRoom, MAX_GUESTS,
  ranking, reroll, results, ROUND_MS, skip, spreadEntries, startGame, submitAnswers, tick, viewOf,
} from '../src/game'
import { defaultPack, decodePack, parsePack } from '../src/prompts'

const id = (index: number) => index.toString(16).padStart(32, '0')
const answers = ['Tea', 'Oranges', 'A soft blanket']
function prepared(n = 4, limit = 12) {
  const room = makeRoom(defaultPack)
  for (let i = 1; i <= n; i++) {
    const player = joinPlayer(room, id(i), `Guest ${i}`)!
    submitAnswers(room, player.id, answers, player.prompts)
  }
  room.options.limit = limit
  return room
}

describe('rounds and scores', () => {
  it('applies the speed bonus and awards 50 points per wrong guess to the author exactly once', () => {
    const room = prepared()
    expect(startGame(room, 1000)).toBe(true)
    const round = current(room)!
    const author = round.entry.authorId
    const [fast, slow, wrong] = round.eligible
    expect(castVote(room, fast, round.entry.id, author, 1000)).toBe(true)
    expect(castVote(room, slow, round.entry.id, author, 16_000)).toBe(true)
    expect(castVote(room, wrong, round.entry.id, fast, 7000)).toBe(true)
    expect(tick(room, 16_001)).toBe(true)
    expect(room.players[fast].score).toBe(120)
    expect(room.players[slow].score).toBe(105)
    expect(room.players[wrong].score).toBe(0)
    expect(room.players[author].score).toBe(50)
    expect(ranking(room).map(r => r.score)).toEqual([120, 105, 50, 0])
    expect(tick(room, 16_001)).toBe(false)
    expect(room.players[author].score).toBe(50)
    expect(guessPoints(ROUND_MS)).toBe(100)
    expect(results(room).rounds[0].votes.filter(v => v.correct)).toHaveLength(2)
    expect(results(room).rounds[0].answerId).toBe(results(room).answers.find(a => a.author === room.players[author].name && a.prompt.en === round.entry.prompt.en)?.id)
    expect(keepsake(room)).toEqual([{ text: round.entry.text, author: room.players[author].name }])
  })

  it('blocks author ballots, duplicate, stale, and expired votes, and conceals author data before reveal', () => {
    const room = prepared()
    startGame(room, 1000)
    const round = current(room)!
    const { authorId, id: entryId } = round.entry
    const guest = round.eligible[0]
    expect(viewOf(room, 1100, authorId).round?.mine).toBe(true)
    const view = viewOf(room, 1100, guest)
    expect(view.round?.mine).toBe(false)
    expect(view.round?.author).toBeUndefined()
    expect(JSON.stringify(view)).not.toContain(authorId)
    expect(castVote(room, authorId, entryId, guest, 1100)).toBe(false)
    expect(castVote(room, guest, 'stale', authorId, 1100)).toBe(false)
    expect(castVote(room, guest, entryId, authorId, 21_000)).toBe(false)
    expect(castVote(room, guest, entryId, authorId, 1100)).toBe(true)
    expect(castVote(room, guest, entryId, authorId, 1100)).toBe(false)
  })

  it('waits for online voters, preserves votes of departed guests, and times out if none are online', () => {
    const room = prepared(3)
    startGame(room, 0)
    const round = current(room)!
    const [first, second] = round.eligible
    room.players[first].online = false
    room.players[second].online = false
    expect(tick(room, 100)).toBe(false)
    expect(tick(room, ROUND_MS)).toBe(true)

    advance(room, 30_000)
    const next = current(room)!
    const [third] = next.eligible
    expect(next.eligible.length).toBeGreaterThan(0)
    castVote(room, third, next.entry.id, next.entry.authorId, 30_500)
    room.players[third].online = false
    expect(viewOf(room, 31_000).round?.voted).toBe(1)
    expect(tick(room, 50_000)).toBe(true)
    expect(room.players[third].score).toBeGreaterThan(100)
  })

  it('skips with no points and advances eight seconds after a reveal', () => {
    const room = prepared(3, 2)
    startGame(room, 100)
    const first = current(room)!
    castVote(room, first.eligible[0], first.entry.id, first.entry.authorId, 150)
    skip(room, 300)
    expect(first.status).toBe('skipped')
    expect(first.authorPoints).toBe(0)
    expect(ranking(room).every(p => p.score === 0)).toBe(true)
    advance(room, 500)
    expect(tick(room, 8499)).toBe(false)
    expect(tick(room, 8500)).toBe(true)
    expect(room.phase).toBe('final')
  })
})

describe('room rules', () => {
  it('requires three completed guests and applies the 12-answer default', () => {
    expect(startGame(prepared(2), 0)).toBe(false)
    const room = prepared(6)
    startGame(room, 0)
    expect(room.deck).toHaveLength(12)
  })

  it('spreads answers across all available authors before drawing again', () => {
    const room = prepared(6)
    const players = Object.values(room.players)
    const deck = spreadEntries(players, 10, () => 0.5)
    const keys = (slice: typeof deck) => new Set(slice.map(entry => entry.authorId))
    expect(keys(deck.slice(0, 6)).size).toBe(6)
    expect(keys(deck.slice(6)).size).toBe(4)
    const favorite = `${players[2].id}-2`
    const pinned = spreadEntries(players, 6, () => 0.5, favorite)
    expect(pinned[0].id).toBe(favorite)
    expect(keys(pinned).size).toBe(6)
  })

  it('admits late voters without changing the deck or candidate letters', () => {
    const room = prepared()
    startGame(room, 0)
    const round = current(room)!
    const letters = viewOf(room, 0).round?.candidates
    const deck = JSON.stringify(room.deck)
    const late = joinPlayer(room, id(5), 'Scone')!
    expect(late.prompts).toEqual([])
    expect(submitAnswers(room, late.id, answers, [])).toBe(false)
    expect(castVote(room, late.id, round.entry.id, round.entry.authorId, 100)).toBe(true)
    expect(JSON.stringify(room.deck)).toBe(deck)
    expect(viewOf(room, 200, late.id).round?.candidates).toEqual(letters)
    expect(letter(29)).toBe('AD')
  })

  it('keeps the same guest on reconnect, suffixes matching names, and caps rooms at 30 people', () => {
    const room = makeRoom(defaultPack)
    const first = joinPlayer(room, id(1), 'Mochi')!
    expect(joinPlayer(room, id(2), '  mochi ')?.name).toBe('mochi (2)')
    first.online = false
    expect(joinPlayer(room, id(1), 'Changed')).toBe(first)
    expect(first.online).toBe(true)
    for (let i = 3; i <= MAX_GUESTS; i++) expect(joinPlayer(room, id(i), `Guest ${i}`)).toBeTruthy()
    expect(joinPlayer(room, id(31), 'Tea')).toBeUndefined()
  })

  it('rerolls a distinct prompt and rejects submissions for the previous prompt set', () => {
    const room = makeRoom(defaultPack)
    const player = joinPlayer(room, id(1), 'Mochi')!
    const original = [...player.prompts]
    expect(reroll(room, player.id, 0, original[0])).toBe(true)
    expect(player.prompts[0]).not.toEqual(original[0])
    expect(new Set(player.prompts.map(p => p.en)).size).toBe(3)
    expect(submitAnswers(room, player.id, answers, original)).toBe(false)
    expect(submitAnswers(room, player.id, answers, player.prompts)).toBe(true)
  })

  it('decodes a UTF-8 bilingual base64url pack and rejects malformed prompt fields', () => {
    const pack = { name: 'お茶', prompts: defaultPack.prompts.slice(0, 4) }
    expect(decodePack(Buffer.from(JSON.stringify(pack)).toString('base64url'))).toEqual(pack)
    expect(() => parsePack(JSON.stringify({ ...pack, prompts: [{ en: 'Only English' }] }))).toThrow()
  })
})
