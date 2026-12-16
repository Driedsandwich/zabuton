import type { DataConnection, Peer } from 'peerjs'
import { randomId, type GameView } from './game'
import type { Prompt } from './prompts'

export type ClientMessage =
  | { kind: 'hello'; id: string }
  | { kind: 'ping' }
  | { kind: 'join'; name: string }
  | { kind: 'answer'; answers: string[]; prompts: Prompt[] }
  | { kind: 'reroll'; index: number; previous: Prompt }
  | { kind: 'vote'; round: string; target: string }
export type ServerMessage =
  | { kind: 'view'; view: GameView }
  | { kind: 'pong' }
  | { kind: 'error'; code: 'join' | 'full' | 'closed' | 'answer' | 'reroll' | 'vote' }

export interface Link {
  send(data: ClientMessage | ServerMessage): void
  close(): void
  onData(data: unknown): void
  onClose(): void
}
type Accept = (link: Link) => void
export const reconnectDelay = (attempt: number) => Math.min(15_000, 500 * 2 ** Math.min(attempt, 5))

function realLink(connection: DataConnection): Link {
  let closed = false
  const link: Link = {
    send(data) {
      if (connection.open && !closed) {
        try { connection.send(data) } catch { link.close() }
      }
    },
    close() {
      if (closed) return
      closed = true
      connection.close()
      link.onClose()
    },
    onData: () => {},
    onClose: () => {},
  }
  connection.on('data', data => { if (!closed) link.onData(data) })
  connection.on('close', link.close)
  connection.on('error', link.close)
  return link
}

interface LocalPacket { from: string; to: string; kind: 'knock' | 'open' | 'data' | 'close'; data?: unknown }

function localLink(channel: BroadcastChannel, from: string, to: string, removed: () => void): Link {
  let closed = false
  const link: Link = {
    send(data) { if (!closed) channel.postMessage({ from, to, kind: 'data', data } satisfies LocalPacket) },
    close() {
      if (closed) return
      closed = true
      channel.postMessage({ from, to, kind: 'close' } satisfies LocalPacket)
      removed()
      link.onClose()
    },
    onData: () => {},
    onClose: () => {},
  }
  return link
}

function localHost(id: string, accept: Accept, status: (ready: boolean) => void) {
  const channel = new BroadcastChannel(id)
  const links = new Map<string, Link>()
  channel.onmessage = ({ data }: MessageEvent<LocalPacket>) => {
    if (!data || data.to !== 'host' || typeof data.from !== 'string') return
    const { from, kind } = data
    if (kind === 'knock') {
      links.get(from)?.close()
      const link = localLink(channel, 'host', from, () => links.delete(from))
      links.set(from, link)
      channel.postMessage({ from: 'host', to: from, kind: 'open' } satisfies LocalPacket)
      accept(link)
    }
    if (kind === 'data') links.get(from)?.onData(data.data)
    if (kind === 'close') links.get(from)?.close()
  }
  status(true)
  return () => {
    for (const link of links.values()) link.close()
    channel.close()
  }
}

export function hostTransport(id: string, demo: boolean, accept: Accept, status: (ready: boolean) => void): () => void {
  if (demo) return localHost(id, accept, status)
  let peer: Peer | undefined
  let stopped = false
  let retry: number | undefined
  let failures = 0

  function schedule() {
    if (stopped || retry !== undefined) return
    status(false)
    retry = window.setTimeout(() => {
      retry = undefined
      if (peer && !peer.destroyed && peer.disconnected) peer.reconnect()
      else if (!peer || peer.destroyed) void connect()
    }, reconnectDelay(failures++))
  }

  async function connect() {
    try {
      const { Peer } = await import('peerjs')
      if (stopped) return
      const instance = peer = new Peer(id, { secure: true })
      instance.on('open', () => {
        window.clearTimeout(retry)
        retry = undefined
        failures = 0
        status(true)
      })
      instance.on('connection', connection => {
        const link = realLink(connection)
        const opening = window.setTimeout(link.close, 12_000)
        connection.on('open', () => {
          window.clearTimeout(opening)
          if (stopped) link.close()
          else accept(link)
        })
        connection.on('close', () => window.clearTimeout(opening))
      })
      instance.on('disconnected', schedule)
      instance.on('error', error => {
        if (error.type === 'unavailable-id' || error.type === 'socket-error' || error.type === 'socket-closed' ||
            error.type === 'server-error' || instance.disconnected || instance.destroyed) schedule()
      })
      instance.on('close', schedule)
    } catch { schedule() }
  }

  void connect()
  return () => {
    stopped = true
    window.clearTimeout(retry)
    peer?.destroy()
  }
}

function localGuest(id: string, accept: Accept, failed: () => void) {
  const channel = new BroadcastChannel(id)
  const address = randomId()
  let link: Link | undefined
  channel.onmessage = ({ data }: MessageEvent<LocalPacket>) => {
    if (!data || data.from !== 'host' || data.to !== address) return
    if (data.kind === 'open' && !link) {
      link = localLink(channel, address, 'host', failed)
      accept(link)
    }
    if (data.kind === 'data') link?.onData(data.data)
    if (data.kind === 'close') link?.close()
  }
  channel.postMessage({ from: address, to: 'host', kind: 'knock' } satisfies LocalPacket)
  return () => {
    link?.close()
    channel.close()
  }
}

export function guestTransport(id: string, demo: boolean, accept: Accept, failed: () => void): () => void {
  if (demo) return localGuest(id, accept, failed)
  let peer: Peer | undefined
  let link: Link | undefined
  let stopped = false
  void import('peerjs').then(({ Peer }) => {
    if (stopped) return
    const instance = peer = new Peer({ secure: true })
    instance.on('open', () => {
      const connection = instance.connect(id, { serialization: 'json', reliable: true })
      link = realLink(connection)
      link.onClose = failed
      connection.on('open', () => { if (!stopped && link) accept(link) })
    })
    instance.on('error', () => { if (!stopped && (!link || instance.destroyed)) failed() })
    instance.on('close', () => { if (!stopped) failed() })
  }).catch(() => { if (!stopped) failed() })
  return () => {
    stopped = true
    link?.close()
    peer?.destroy()
  }
}
