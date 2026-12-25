# Zabuton · Who wrote this? / だれの答え？

Zabuton is a bilingual year-end party game for a Japanese 忘年会, holiday office gathering, or family party. The room’s own answers become the quiz. The host uses a shared screen, and guests play on their phones with no accounts or installs.

## Play

1. Open https://driedsandwich.github.io/zabuton/ on the big screen and choose **Create room**. Guests scan the QR code or open the displayed join link. The four-letter room code lets guests verify they’re in the right room.
2. Guests enter a display name and answer three short prompts. **Another prompt** swaps one prompt. After at least three guests submit, the host can select **Start game**. The default game draws up to 12 answers and spreads them across authors.
3. Everyone sees the same lettered candidates. Guests select a candidate and then tap **Send vote**. The answer’s author sits out. All votes in or 20 seconds elapsed reveals the author. A correct guess earns 100 points plus up to 20 for speed. An author earns 50 points per wrong guess.
4. The host has **Next**, **Skip**, and **End** controls. Space starts or advances, **S** skips, and **E** opens the end confirmation. Automatic advance is on by default and gives each reveal eight seconds.
5. At **The night in quotes**, players can use **Save image** for a PNG with up to three revealed quotes and the final ranking. The host also has **Download results JSON** for submitted answers, rounds, individual votes, and scores.

Use **Try the offline demo** or open `?demo=1` to play with four bots. **Open demo phone** opens a playable guest view in another tab of the same browser profile. The interface follows the browser’s language and has an English/日本語 switch on every screen.

## Local development

Use npm with Node.js 22.12+ on the 22.x line, or Node.js 24.x or 26.x.

```sh
npm ci
npm run dev
```

Build and preview the production files.

```sh
npm run build
npm run preview
```

Run `npm test` (unit), `npm run test:e2e` (offline demo in a browser) and `npm run test:peer` (live PeerJS). The browser tests need Chromium: run `npx playwright install chromium` once, or set `ZABUTON_CHROMIUM` to an existing Chromium executable. Screenshots are in [shots/](./shots/). Release notes are in [CHANGELOG.md](./CHANGELOG.md).

## GitHub Pages

1. Run `npm ci` and `npm run build`.
2. Publish the **contents** of `dist/` to the root of a Pages branch such as `gh-pages`. Preserve the hidden `.nojekyll` file. In the repository’s Pages settings, select **Deploy from a branch**, then select the branch and **/ (root)**. A GitHub Pages Actions workflow can instead upload `dist/` as the Pages artifact.
3. Open the published HTTPS URL on the host screen. Vite’s `base: './'` makes the same build work at a repository subpath. The invite link includes that subpath.

To add the hackathon tracking script before building, put the organizer’s script at the `MERRY_SHIPMAS_TRACKING_SCRIPT` marker in `index.html`. [GitHub Pages publishing sources](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site), [Vite relative base](https://vite.dev/guide/build.html#relative-base).

## Privacy and connections

Names and answers go to the host’s browser. Names and the answers that come up during play are shown to the room, and the host can download all submitted answers. No application server receives them.

The host’s browser stores the current room in localStorage so it can resume at the same URL. It retains the latest game until the host replaces the room or clears site data. Phones store a random reconnect ID for the room and a language preference. The app has no application server or analytics. PeerJS Cloud brokers live WebRTC connections, which can use its bundled ICE configuration for discovery and encrypted relay. Exports are generated and downloaded locally. [PeerJS FAQ](https://peerjs.com/client/faq).

A room admits up to 30 guests. Duplicate names get a suffix. Players reconnect automatically and retain their existing score and vote. Late arrivals can vote as soon as they join a live round. The set of answers is fixed at Start. Leaving guests with no vote stop counting toward the all-voted condition once the host detects the disconnect.

## Custom prompt packs and AI agents

The built-in pack has 36 Japanese and English prompts. Apply a custom pack in **Settings** by pasting JSON, or pass UTF-8 JSON as unpadded base64url in `?pack=<encoded>` when creating a room. Previously assigned prompts stay with their guests. The host publishes [llms.txt](./public/llms.txt), [pack.schema.json](./public/pack.schema.json), and [packs/example.json](./public/packs/example.json) at the corresponding paths on the static site. Use gentle prompts suitable for family and workplace settings.

Built with AI assistance: OpenAI Codex

Source license is [MIT](./LICENSE). Bundled dependency notices are in [public/licenses/](./public/licenses/).
