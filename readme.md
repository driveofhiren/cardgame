# Judgement

An online trick-taking card game for 2 to 6 players.

-   `my-card-game/`: the React frontend, hosted on S3
-   `server/`: the WebSocket game server, hosted on Render. `game.js` holds the rules, `server.js` the connections.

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

`npm run build` in `my-card-game/` creates the `build/` folder to upload to S3. It connects to the Render server unless you set `REACT_APP_SERVER_URL` when building.

### Judgement Game Rules

**Objective**: Earn points by predicting how many rounds you can win.

**Game Setup**:

-   Host a game with desired players
-   Remaining players have to join game through that Room Id.
-   Players are dealt a hand of cards.
-   Each player sets a target for how many rounds they think they can win.

**Target Setting**:

-   Players take turns setting their targets.
-   The total of all targets cannot equal the total number of cards.
-   The last player must avoid making the total equal to the number of cards.

**Playing Cards**:

-   Players play one card per round. The first card determines the lead suit.
-   Players must follow the lead suit if they can; otherwise, they can play any card.
-   If there's no lead suit, the first player can choose any card.

**Master Suit**:

-   A "Master Suit" is chosen at the start of each round and is stronger than other suits.

**Winning a Round**:

-   The player with the highest-ranked card of the lead suit wins the round, unless a Master Suit card is played.

**Scoring**:

-   If a player wins the exact number of rounds they predicted, they earn points equal to their target plus a 10-point bonus.
-   Players are ranked by their total points at the end.

**End of Game**:

-   The game continues until each player has only 1 card left. Ties can occur.
