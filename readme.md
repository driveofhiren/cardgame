# Judgement

An online trick-taking card game for 2 to 6 players, also known as Kachuful.

-   `my-card-game/`: the React frontend, hosted on Vercel. `App.js` picks the screen, `useGame.js` holds the current game, and each screen is in `Components/`. Colours for the four themes are in `themes.css`.
-   `server/`: the WebSocket game server, hosted on Render. `game.js` holds the rules, `bot.js` the computer players, `play.js` runs a game and `server.js` handles connections.

In a room with friends every turn has a time limit, kept by the server. When it runs out the computer plays that turn, and after two in a row it plays on until the person is back. Finished rounds are saved in the browser for the stats screen (`stats.js`).

Games against computers run in the browser with the same rules, so they start at once even while the server is asleep. The website has a copy of `game.js`, `bot.js` and `play.js` in `src/engine/`. After changing them in `server/`, copy them over (a server test fails if you forget):

```bash
cd server && npm run sync
```

### Run it locally

In one terminal, start the server on port 8080:

```bash
cd server && npm install && npm run dev
```

In another, start the frontend:

```bash
cd my-card-game && npm install && npm start
```

It connects to port 8080 on whatever address you opened, so phones on the same Wi-Fi can join at `http://<your computer's IP>:3000`.

### Test

```bash
cd server && npm test
```

```bash
cd my-card-game && CI=true npm test
```

### Deploy

Deploy the **server first**, then the frontend. The server works with older frontends, but this frontend needs the server to keep score.

Settings for the server's web service on Render:

| Setting        | Value         |
| -------------- | ------------- |
| Root Directory | `server`      |
| Build Command  | `npm install` |
| Start Command  | `npm start`   |

Render's Logs page shows a line whenever someone connects, creates a room, joins or leaves. The server keeps rooms in memory, so a deploy or restart ends the games being played.

On Vercel, set the project's Root Directory to `my-card-game`. The site connects to the Render server unless you set `REACT_APP_SERVER_URL` in the project's environment variables.

### Rules

**Goal**: say how many tricks you'll win, then win exactly that many.

**Rounds**: round 1 starts with as many cards each as there are rounds. Every round after that has one card fewer, down to 1.

**Bids**: players bid one after another, and everyone sees each bid as it is made. The first bid moves one seat along every round. The last bidder can't pick the number that makes all bids add up to the number of tricks, so somebody always misses.

**Playing**:

-   After the bids, the player after the first bidder leads the first trick. After that, the winner of a trick leads the next one.
-   Everyone plays one card and has to follow the suit that was led if they can.
-   The master suit goes spades, diamonds, clubs, hearts and round again, one per round. The highest master card wins the trick. Without one, the highest card of the suit that was led wins.

**Scoring**: hit your bid exactly and you get 10 points plus your bid. Miss it either way and you get nothing. The highest total after the last round wins, and ties are possible.

**Computer players**: any player can fill empty seats with computers, before or during a game. If someone leaves, a computer can cover for them until they return. A friend who joins later takes over a computer's seat.
