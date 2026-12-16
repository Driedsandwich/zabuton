import { castVote, current, joinPlayer, submitAnswers, type Room } from './game'
import { defaultPack } from './prompts'

// Demo players use nicknames and fictional answers.
const bots = [
  { name: 'Mochi', prompts: [0, 13, 24], answers: ['A secondhand rice cooker that sings when dinner is ready.', 'Tiny bear-shaped biscuits.', 'The little bakery by the station.'] },
  { name: 'Yuzu', prompts: [1, 9, 18], answers: ['A pigeon chasing a leaf like it owed it money.', 'Folding a fitted sheet, almost.', 'A tiny dog named Gyoza.'] },
  { name: 'Soba', prompts: [2, 15, 20], answers: ['A note tucked into my lunchbox.', 'The humble binder clip.', 'Rain on the roof and a blanket to myself.'] },
  { name: 'Kinako', prompts: [3, 16, 28], answers: ['Small Victories and Big Sweaters.', 'A receipt for the best bowl of noodles.', 'A very determined snail with a scarf.'] },
]
const botId = (i: number) => String(i + 1).repeat(32)
export const firstDemoEntry = `${botId(0)}-0`
export const isBot = (id: string) => bots.some((_, i) => botId(i) === id)

export function populateDemo(room: Room) {
  bots.forEach((bot, i) => {
    const id = botId(i)
    const player = joinPlayer(room, id, bot.name)!
    if (room.pack.name === defaultPack.name) player.prompts = bot.prompts.map(n => defaultPack.prompts[n])
    const answers = player.prompts.map((prompt, slot) => {
      const matching = defaultPack.prompts.findIndex(p => p.en === prompt.en && p.ja === prompt.ja)
      const known = bot.prompts.indexOf(matching)
      return known >= 0 ? bot.answers[known] : ['A little more time for tea.', 'The first snowfall.', 'Something made by hand.'][slot]
    })
    submitAnswers(room, id, answers, player.prompts)
  })
}

export function voteAsBots(room: Room, now: number): boolean {
  const round = current(room)
  if (!round || room.phase !== 'voting') return false
  let changed = false
  bots.forEach((_, i) => {
    const id = botId(i)
    if (now - round.start < 5_200 + i * 1_900) return
    const mistaken = round.candidates.find(p => p.id !== round.entry.authorId && p.id !== id)
    const target = (i + room.rounds.length) % 3 === 0 ? mistaken?.id : round.entry.authorId
    if (target && castVote(room, id, round.entry.id, target, now)) changed = true
  })
  return changed
}
