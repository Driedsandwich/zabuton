export interface Prompt { en: string; ja: string }
export interface Pack { name: string; prompts: Prompt[] }

export const defaultPack: Pack = {
  name: 'A Year to Remember',
  prompts: [
    { en: 'What was the best thing you bought this year?', ja: '今年買ってよかったものは？' },
    { en: 'What made you laugh the most this year?', ja: '今年いちばん笑ったことは？' },
    { en: 'What small thing made your year better?', ja: '今年をちょっと良くしてくれたものは？' },
    { en: 'What would the title of your year be?', ja: '今年の自分にタイトルをつけるなら？' },
    { en: 'What food could you happily eat every week?', ja: '毎週食べても飽きないものは？' },
    { en: 'What ordinary task are you surprisingly good at?', ja: '意外と得意な日常の作業は？' },
    { en: 'What was your favorite sound this year?', ja: '今年いちばん好きだった音は？' },
    { en: 'What was your most-used emoji this year?', ja: '今年よく使った絵文字は？' },
    { en: 'What is your ideal slow morning?', ja: '理想ののんびりした朝は？' },
    { en: 'What did you learn to do a little better?', ja: '今年、少し上達したことは？' },
    { en: 'What would your houseplant say about you?', ja: '観葉植物が話せたら、あなたのことを何と言いそう？' },
    { en: 'What smell always feels like coming home?', ja: '家に帰ってきた気分になる香りは？' },
    { en: 'What tiny win would you give yourself a medal for?', ja: 'メダルをあげたい、自分の小さな達成は？' },
    { en: 'What snack should be available everywhere?', ja: 'どこでも買えたらうれしいおやつは？' },
    { en: 'What is the best free thing you enjoyed this year?', ja: '今年楽しんだ、お金のかからないことは？' },
    { en: 'What everyday object deserves a little applause?', ja: '拍手を送りたい身近な道具は？' },
    { en: 'What would you put in a time capsule for this year?', ja: '今年のタイムカプセルに何を入れる？' },
    { en: 'What book, show, or song kept you company?', ja: '今年のおともだった本、番組、曲は？' },
    { en: 'What food would you name a pet after?', ja: '食べ物からペットの名前をつけるなら？' },
    { en: 'What little tradition would you like to start?', ja: '始めてみたい小さな習慣や行事は？' },
    { en: 'What was your coziest moment this year?', ja: '今年いちばんほっとした瞬間は？' },
    { en: 'What did you make with your hands this year?', ja: '今年、自分の手で作ったものは？' },
    { en: 'What would your ideal vending machine sell?', ja: '理想の自動販売機では何を売っている？' },
    { en: 'What would you bring to a picnic for everyone?', ja: 'みんなでピクニックに行くなら何を持っていく？' },
    { en: 'What ordinary place made you happy this year?', ja: '今年、行くとうれしくなった身近な場所は？' },
    { en: 'What game could you play for hours?', ja: '何時間でも遊べそうなゲームは？' },
    { en: 'What fruit matches your mood today?', ja: '今日の気分を果物に例えるなら？' },
    { en: 'What discovery did you tell everyone about?', ja: '思わずみんなに話した発見は？' },
    { en: 'What would be the mascot for your year?', ja: '今年の自分を表すマスコットは？' },
    { en: 'What would you choose as the best seat in a room?', ja: '部屋の中で、どんな席がいちばん好き？' },
    { en: 'What would you add to a perfect rainy afternoon?', ja: '雨の午後を楽しむなら、何があるといい？' },
    { en: 'What color would you paint the coming year?', ja: '来年を色で表すなら何色にしたい？' },
    { en: 'What dish would you happily learn to make?', ja: '作れるようになったらうれしい料理は？' },
    { en: 'What would you name a shop that sells your favorite things?', ja: '好きなものばかり並べたお店に名前をつけるなら？' },
    { en: 'What would you like a little more time for next year?', ja: '来年、もう少し時間をかけたいことは？' },
    { en: 'What would you add to a winter care package?', ja: '冬のちょっとした贈り物に何を添える？' },
  ],
}

function within(value: unknown, max: number): value is string {
  return typeof value === 'string' && !!value.trim() && [...value].length <= max
}

export function parsePack(json: string): Pack {
  if (json.length > 150_000) throw new Error('pack')
  const pack = JSON.parse(json)
  if (!pack || Object.keys(pack).length !== 2 || !within(pack.name, 80) ||
      !Array.isArray(pack.prompts) || pack.prompts.length < 4 || pack.prompts.length > 100 ||
      !pack.prompts.every((p: Prompt) => p && Object.keys(p).length === 2 && within(p.en, 160) && within(p.ja, 160))) {
    throw new Error('pack')
  }
  const prompts: Prompt[] = pack.prompts.map((p: Prompt) => ({ en: p.en.trim(), ja: p.ja.trim() }))
  if (new Set(prompts.map(prompt => JSON.stringify(prompt))).size !== prompts.length) throw new Error('pack')
  return { name: pack.name.trim(), prompts }
}

export function decodePack(encoded: string): Pack {
  if (!/^[\w-]{1,200000}$/.test(encoded)) throw new Error('pack')
  const bytes = Uint8Array.from(atob(encoded.replace(/-/g, '+').replace(/_/g, '/')), ch => ch.charCodeAt(0))
  return parsePack(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
}
