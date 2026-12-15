# Who is your Secret Santa 🎅

A Secret Santa guessing game for a group sharing one screen (phone, tablet or projector).
React + Vite. Single-device games need no backend (progress is saved in `localStorage`);
online game rooms use a small Netlify Function with Netlify Database.

```bash
npm install
npm run dev:api  # local rooms API on :8787 (in-memory Postgres emulator), only needed for game rooms
npm run dev      # play locally (proxies /api to :8787)
npm test         # unit tests: game logic + rooms API (against the local emulator)
npm run build    # static build in dist/
```

## How it works

**Game room (🌐 Create a game room):** the big screen creates a room and shows a code, a QR code and a link
(`…/?room=CODE`). Everyone opens the link on their own phone, types their name, picks who they are
Secret Santa for and writes a clue. The big screen lists who has joined and who is ready, and can
remove someone or reset their pick. **Start Game** unlocks when at least 3 people are in and everyone
is ready; the game is then played on the big screen while phones show whose turn it is and the progress.
Rooms are deleted after 3 days. Phones check for updates every few seconds.

**Admin panel (⚙️):** an organiser can enter everything in one place instead of passing the device around:
members, who gives to whom, and each clue. It also lets you
- paste a list (`Santa, Receiver, Clue` per line, from a spreadsheet),
- randomly assign everyone who has no receiver yet (existing pairs and clues are kept),
- see an answer sheet during the game, or stop the game to edit pairs.
The panel is locked with an optional PIN (a light lock for a shared screen, stored on the device; not real security).

**Or pass the device around:**
1. Add the players (3 to 50, no duplicates). From 13 players on, the screens switch to a compact layout, names are sorted A→Z, and the guess screen gets a "Find a name" filter.
2. Each person secretly adds: their name (Santa), who they give to, and a clue that doesn't contain their name. The clue is hidden after saving.
3. **Start Game** unlocks once everyone gives once and receives once.
4. Tap a gift box. That player guesses their Santa from the clue; after 2 wrong guesses they can **Reveal**.
5. The Santa who was found plays next. When the chain loops back to someone who has played, pick from the remaining players.
6. At the end, every Santa → receiver pair is shown.

## Code layout
- `server/api.js` – the rooms API (`/api/rooms/...`); `netlify/functions/api.mjs` runs it on Netlify,
  `server/dev-server.mjs` runs it locally. Tables are in `netlify/database/migrations/`.
- `src/online/` – the API client and the polling hook used by the lobby and the phone screens.
- `src/logic/` – pure game logic (validation, state machine, storage) with Vitest tests. No React.
- `src/screens/` – the screens; `src/components/` – Santa, sleigh, gifts, snow, lights, confetti.
- `src/sound.js` – sound effects generated with the Web Audio API (mute button in the corner).
- Animations respect `prefers-reduced-motion`.
