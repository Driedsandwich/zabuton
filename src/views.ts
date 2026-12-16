import type { GameView, Rank, Room } from './game'
import { ANSWER_LIMIT, MAX_ROUNDS, MIN_READY, NAME_LIMIT } from './game'
import type { GuestController, HostController } from './controllers'
import type { Key, Lang, Translate } from './i18n'

export const escape = (s: string) => s.replace(/[&<>"']/g, ch =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!)
export const disabled = (when: unknown) => when ? ' disabled' : ''
export const art = import.meta.env.BASE_URL + 'cushions.webp'
const cushion = '<span class="mark" aria-hidden="true"><i></i><i></i></span>'
const btn = (action: string, label: string, className = '', off = false, extra = '') =>
  `<button type="button" data-act="${action}" class="btn ${className}"${disabled(off)} ${extra}>${label}</button>`
const count = (n: number) => String(n).padStart(2, '0')

export function frame(content: string, t: Translate, lang: Lang, guest: boolean, tag = '', right = '') {
  return `<div class="shell ${guest ? 'phone' : 'stage'}">
    <header class="mast">
      <div class="brand">${cushion}<div><div class="wordmark">Zabuton<span>.</span></div><div class="subtitle">${t('subtitle')}</div></div></div>
      <div class="mast-right">${tag ? `<span class="mast-tag">${tag}</span>` : ''}${right}
        ${btn('lang', lang === 'en' ? '日本語' : 'English', 'quiet lang', false, `lang="${lang === 'en' ? 'ja' : 'en'}"`)}
      </div>
    </header>
    <main id="main">${content}</main>
    <footer class="foot"><span>${t('footer')}</span><span>v1.1.0</span></footer>
  </div>`
}

export function intro(t: Translate, saved: boolean, demo: boolean, err: string) {
  return `<section class="welcome hero panel-dark">
    <img class="hero-art" src="${art}" alt="">
    <div class="hero-copy">
      <p class="eyebrow gold">${t('party')}</p><h1>${t('pull')}</h1><p class="hero-intro">${t('intro')}</p>
      <div class="hero-actions">
        ${btn(saved ? 'resume' : 'create', t(saved ? 'resume' : 'create') + ' <span aria-hidden="true">↗</span>', 'primary')}
        ${saved ? btn('new', t('newRoom'), 'on-dark') : ''}
        ${!demo ? `<a class="btn on-dark" href="?demo=1">${t('tryDemo')}</a>` : ''}
      </div>${err ? `<p class="light-message" role="alert">${err}</p>` : ''}
    </div>
  </section>`
}

export function hostLobby(host: HostController, view: GameView, url: string, qr: string, t: Translate) {
  const players = Object.values(host.room.players)
  return `<div class="lobby-grid">
    <section class="hero panel-dark lobby-hero">
      <img class="hero-art" src="${art}" alt="">
      <div class="hero-copy">
        <p class="eyebrow gold">${t('party')}</p>
        <h1>${t('pull')}</h1><p class="hero-intro">${t('intro')}</p>
      </div>
      ${host.demo ? `<a class="demo-phone btn on-dark" target="_blank" rel="noopener" href="${escape(url)}">${t('openPhone')} <span aria-hidden="true">↗</span></a>` : ''}
    </section>
    <section class="qr-panel panel">
      <div class="qr-heading"><p class="eyebrow">${t('scan')}</p><p class="room-label">${t('code')}</p></div>
      <h2 class="room-code">${view.code}</h2>
      <div class="qr-wrap">${qr ? `<img class="qr" src="${qr}" alt="${t('scan')}">` : ''}</div>
      <a class="room-url" href="${escape(url)}" target="_blank" rel="noopener">${escape(url.replace(/^https?:\/\//, ''))}</a>
      ${btn('copy', t('copy'), 'quiet copy')}
      ${host.demo ? `<p class="qr-note">${t('demoNote')}</p>` : !host.ready ? `<p class="qr-note" role="status">${t('hostOffline')}</p>` : ''}
    </section>
    <section class="roster panel">
      <div class="roster-heading">
        <div><h2>${t('who')}</h2><p>${t('min')}</p></div>
        <strong class="ready-count"><span class="status-dot" aria-hidden="true"></span>${view.ready} / ${players.length} ${t('ready')}</strong>
      </div>
      <ul class="players">${players.map((p, i) => `<li class="${p.online ? '' : 'player-away'}">
        <span class="avatar hue-${i % 4}" aria-hidden="true">${escape([...p.name][0].toUpperCase())}</span>
        <span class="player-name"><b>${escape(p.name)}</b><small>${!p.online ? t('away') : p.answers.length ? '✓ ' + t('ready') : t('answering')}</small></span>
      </li>`).join('')}</ul>
      ${players.length ? '' : `<p class="hint">${t('waitGuests')}</p>`}
    </section>
  </div>`
}

function scoreboard(items: Rank[], t: Translate, final = false) {
  return `<div class="scores"><h2>${t(final ? 'final' : 'top')}</h2><ol>${items.map(r => `<li>
    <span class="place">${r.place}</span><span class="rank-name">${escape(r.name)}</span><strong>${r.score}</strong></li>`).join('')}</ol></div>`
}

export function roundStage(view: GameView, t: Translate, lang: Lang) {
  const round = view.round!
  const reveal = view.phase === 'reveal'
  return `<div class="round-grid ${reveal ? 'is-reveal' : ''}">
    <section class="question panel">
      <div class="round-heading"><span class="round-badge">${t('round')} ${count(round.number)} / ${count(view.total)}</span><h1>${t(reveal ? 'reveal' : 'title')}</h1></div>
      <p class="prompt-context">${escape(round.prompt[lang])}</p>
      <blockquote class="quote ${round.text.length > 100 ? 'quote-long' : round.text.length > 66 ? 'quote-medium' : ''}">${escape(round.text)}</blockquote>
      ${reveal ? `<div class="author-banner"><div><span class="eyebrow">${t('author')}</span><strong>
        <span class="letter">${round.author!.letter}</span> ${escape(round.author!.name)}</strong></div>
        <div class="celebrate" aria-hidden="true"><i>✷</i><i>✦</i><i>✧</i></div></div>
        <div class="round-outcome"><div><span class="eyebrow">${t('right')}</span><p>${round.correct!.map(r => escape(r.name)).join(' · ') || t('nobody')}</p></div>
        <div><span class="eyebrow">${t('fooled')}</span><p>+${round.authorPoints}</p></div></div>`
        : `<ol class="candidates ${round.candidates.length > 12 ? 'many' : ''}" aria-label="${t('pick')}">${round.candidates.map(c =>
          `<li><span class="letter">${c.letter}</span><span>${escape(c.name)}</span></li>`).join('')}</ol>`}
    </section>
    <aside class="round-side panel-dark">
      ${reveal ? `<div class="reveal-emblem" aria-hidden="true"><span>✦</span><i>✧</i></div>` : `<div class="timer-wrap">
        <span class="eyebrow gold">${t('time')}</span><div class="timer-ring" role="timer" aria-label="${t('time')}"><span id="time-number">20</span></div>
        <span class="vote-count">${round.voted} / ${round.eligible} ${t('submitted')}</span></div>`}
      ${scoreboard(view.ranks.slice(0, 3), t)}
    </aside>
  </div>`
}

export function hostControls(room: Room, readyCount: number, networkReady: boolean, t: Translate) {
  const lobby = room.phase === 'lobby'
  return `<nav class="host-controls" aria-label="${t('stage')}">
    <div class="control-group">
      ${lobby ? `<label class="round-limit"><span>${t('roundLimit')}</span><input type="number" data-act="limit" min="1" max="${MAX_ROUNDS}" value="${room.options.limit}"></label>` : ''}
      <label class="auto"><input type="checkbox" data-act="auto" ${room.options.auto ? 'checked' : ''}> ${t('auto')}</label>
      <span class="desktop-keys" title="${t('keyHelp')}"><kbd>Space</kbd> ${t(lobby ? 'start' : 'next')}</span>
    </div>
    <div class="control-group">
      ${lobby ? btn('start', t('start') + ' <span aria-hidden="true">→</span>', 'primary', readyCount < MIN_READY || !networkReady, 'aria-keyshortcuts="Space"') :
        btn('skip', t('skip'), 'quiet', room.phase !== 'voting', 'aria-keyshortcuts="S"') + btn('end', t('end'), 'quiet', false, 'aria-keyshortcuts="E"') +
        btn('next', t(room.phase === 'reveal' && room.rounds.length === room.deck.length ? 'finish' : 'next') + ' <span aria-hidden="true">→</span>',
          'primary', false, 'aria-keyshortcuts="Space"')}
    </div>
  </nav>`
}

export function finalView(view: GameView, t: Translate, guest: boolean) {
  return `<section class="final-view">
    <div class="final-head panel-dark"><div>
      <p class="eyebrow gold">${t('keepsakeSub')}</p><h1>${t('keepsake')}</h1>
      </div><img src="${art}" alt=""></div>
    <div class="final-body panel">
      <div class="keepsake-quotes">
        ${view.quotes?.map((q, i) => `<figure><span class="quote-flower hue-${i}" aria-hidden="true">✦</span>
          <blockquote>${escape(q.text)}</blockquote><figcaption>${escape(q.author)}</figcaption></figure>`).join('') ||
            `<p>${t('emptyQuotes')}</p>`}
      </div>
      ${scoreboard(view.ranks, t, true)}
    </div>
    <div class="final-actions">${btn('save', t('save') + ' <span aria-hidden="true">↓</span>', 'primary')}
      ${guest ? '' : btn('export', t('export'), 'quiet') + btn('new', t('newRoom'), 'quiet')}</div>
  </section>`
}

const errorKeys = { join: 'errorJoin', full: 'errorFull', closed: 'errorClosed', answer: 'errorAnswer', reroll: 'errorReroll', vote: 'errorVote' } satisfies Record<string, Key>

export function guestView(guest: GuestController, lang: Lang, t: Translate, name: string, drafts: string[], selected: string) {
  const view = guest.view
  const code = guest.roomId.split('-')[1]
  const pending = !!guest.pending
  const offline = guest.status !== 'online'
  const status = `<span class="connection ${offline ? 'waiting' : ''}" role="status"><i class="status-dot"></i>
    ${t(guest.status === 'online' ? 'online' : guest.status === 'offline' ? 'reconnecting' : 'connecting')}</span>`
  const error = guest.error ? `<p class="form-error" role="alert">${t(errorKeys[guest.error])}</p>` : ''
  const round = view?.round
  if (!view?.me) {
    return `<section class="join-hero panel-dark"><img src="${art}" alt=""><p class="eyebrow gold">${t('lobby')}</p><h1>${t('phoneJoin')}</h1></section>
      <section class="join-form panel">
        <div class="join-code"><div><p>${t('code')}</p><strong>${code}</strong></div>${status}</div>
        <form data-form="join">
          <label for="nickname">${t('displayName')}</label>
          <input id="nickname" data-focus="nickname" name="nickname" type="text" maxlength="${NAME_LIMIT}" required
            autocomplete="nickname" autocapitalize="words" placeholder="${t('placeholder')}" value="${escape(name)}">
          ${error}
          <button type="submit" class="btn primary full"${disabled(offline || pending || view?.phase === 'final')}>${t(view?.phase === 'final' ? 'errorClosed' : pending ? 'sending' : 'join')} <span aria-hidden="true">→</span></button>
        </form>
        ${guest.demo && offline ? `<p class="privacy">${t('demoConnect')}</p>` : ''}
        <p class="privacy">${t('privacy')}</p>
      </section>`
  }
  if (view?.phase === 'final') return finalView(view, t, true)
  const me = view!.me!
  const heading = (title: Key, sub = '') =>
    `<div class="phone-heading"><div class="phone-meta"><div class="phone-identity"><b class="mini-code">${code}</b><span class="my-name">${escape(me.name)}</span></div>${status}</div>
      <h1>${t(title)}</h1>${sub ? `<p>${sub}</p>` : ''}</div>`
  if (view!.phase === 'lobby' && !me.done) {
    return `<section class="panel phone-card">${heading('little', t('answerIntro'))}
      <form data-form="answer">
      ${me.prompts.map((p, i) => `<div class="prompt-slot"><div class="prompt-tools"><span class="prompt-index">${i + 1} / 3</span>
        ${btn('reroll', '↻ ' + t('another'), 'quiet reroll', offline || pending, `data-index="${i}" data-focus="reroll-${i}"`)}</div>
        <label for="answer-${i}">${escape(p[lang])}</label>
        <textarea id="answer-${i}" data-focus="answer-${i}" name="answer-${i}" maxlength="${ANSWER_LIMIT}" required rows="2"
          placeholder="${t('answerPlaceholder')}">${escape(drafts[i] ?? '')}</textarea></div>`).join('')}
      ${error}<button type="submit" class="btn primary full"${disabled(offline || pending)}>${t(pending && guest.pending?.kind === 'answer' ? 'sending' : 'sendAnswers')} <span aria-hidden="true">→</span></button>
      </form></section>`
  }
  if (!round) {
    return `<section class="panel phone-card">${heading('allSet')}
      <div class="phone-message"><span class="phone-symbol" aria-hidden="true">✓</span><p>${t('lookUp')}</p></div></section>`
  }
  const timing = `<span class="phone-timer"><span aria-hidden="true">◷</span> <span id="time-number">20</span>s</span>`
  const quote = `<div class="phone-question"><div><span class="round-badge">${t('round')} ${round.number} / ${view!.total}</span>
    ${view!.phase === 'voting' ? timing : ''}</div><p>${escape(round.prompt[lang])}</p><blockquote>${escape(round.text)}</blockquote></div>`
  if (view!.phase === 'reveal') {
    const guessed = round.sent === round.author!.id
    return `<section class="panel phone-card">${heading(guessed ? 'goodGuess' : 'reveal')}${quote}
      <div class="phone-result"><p class="eyebrow">${t('author')}</p>
        <strong><span class="letter">${round.author!.letter}</span> ${escape(round.author!.name)}</strong></div>
      ${round.sent ? `<p class="phone-ack" role="status">✓ ${t('sent')}</p>` : ''}
      <div class="phone-score"><span>${t('score')}</span><b>${me.score}</b></div></section>`
  }
  if (round.mine) {
    return `<section class="panel phone-card">${heading('title')}${quote}
      <div class="phone-message own"><span class="phone-symbol" aria-hidden="true">✦</span>
        <h2>${t('own')}</h2><p>${t('ownDetail')}</p></div></section>`
  }
  return `<section class="panel phone-card">${heading('title')}${quote}
    <h2 class="pick-heading">${t('pick')}</h2>
    <div class="ballot" role="group" aria-label="${t('pick')}">${round.candidates.map(c => {
      const sent = round.sent === c.id
      const picked = !round.sent && c.id === selected
      return btn('candidate', `<span class="letter">${c.letter}</span><span>${escape(c.name)}</span>
        ${sent ? `<span class="ballot-status">✓ ${t('sent')}</span>` : picked ? `<span class="ballot-status">${t('selected')}</span>` : ''}`,
        `choice ${sent ? 'sent' : picked ? 'selected' : ''}`, !!round.sent || pending,
        `data-value="${c.id}" data-focus="candidate-${c.id}" aria-pressed="${sent || picked}"`)
    }).join('')}</div>
    ${error}${btn('sendVote', round.sent ? '✓ ' + t('sent') : t(pending ? 'sending' : 'sendVote'), `full vote-send ${round.sent ? 'confirmed' : 'primary'}`,
      !!round.sent || !selected || offline || pending, 'data-focus="send-vote"')}</section>`
}

export function settings(room: Room, t: Translate) {
  return `<h2 id="dialog-title">${t('settings')}</h2><p><b>${t('pack')}</b> · ${escape(room.pack.name)}</p>
    <label for="pack-input">${t('packJSON')}</label>
    <textarea id="pack-input" rows="7" spellcheck="false" placeholder='{"name":"…","prompts":[…]}'></textarea>
    <p id="settings-status" class="hint" role="status"></p><div class="dialog-actions">
    ${btn('packReset', t('packReset'), 'quiet')}${btn('packApply', t('packApply'), 'primary')}</div>
    <h3>${t('shortcuts')}</h3><p class="hint">${t('keyHelp')}</p>
    <div class="dialog-actions">${btn('closeDialog', t('close'), 'quiet')}</div>`
}
