# ⚔️ RPS Arena — Customizable Rock Paper Scissors

A modern, responsive Rock Paper Scissors game with **dynamic rules for any odd number of moves**, a **Settings modal** (add / edit / remove / drag-and-drop reorder), **HMAC-SHA256 commit-reveal fairness verification**, and an optional **AI rules assistant**.

Built with HTML5, CSS3, Bootstrap 5, Vanilla JavaScript, Node.js, Express.js, and the Node.js Crypto module. No frontend framework required.

---

## 1. Project Architecture

```
customizable-rock-paper-scissors\
├── package.json              # Dependencies (express) and npm scripts
├── server.js                 # Express API, HMAC commitments, server-side state
├── README.md                 # This guide
├── test/
│   └── game.test.js          # Automated tests (node:test)
├── server/
│   ├── move-names.js         # Meaningful random name generator
│   └── help-bot.js           # Optional AI rules assistant
└── public/
    ├── index.html            # Game UI + Bootstrap 5 modals
    ├── css/
    │   └── style.css         # Gaming dark theme, hover effects, animations
    └── js/
        ├── game-rules.js     # Shared rules module (Node.js AND browser)
        └── app.js            # Frontend controller, drag & drop, Web Crypto verification
```

**Why a shared rules file?** `public/js/game-rules.js` is loaded by Node with `require(...)` on the server and by a `<script>` tag in the browser. That guarantees the server and client always compute identical winners.

**Server-side state only:** the move list, pending computer choices, and secrets live in memory inside `server.js`. No database or login is needed; restarting the server resets to Rock, Paper, Scissors.

---

## 2. How the Dynamic Game Logic Works

For an odd number of moves `N ≥ 3`, the moves are placed in the order shown in Settings: `M[0], M[1], ..., M[N-1]`.

- Each move beats the `(N - 1) / 2` moves immediately **before** it in the list (wrapping around from `0` to `N - 1`).
- Each move loses to the remaining `(N - 1) / 2` moves (the ones immediately **after** it).
- A move never beats itself.

With the default order `[Rock, Paper, Scissors]` (`N = 3`, half = 1):

| Move | Beats | Loses to |
|------|-------|----------|
| Rock | Scissors | Paper |
| Paper | Rock | Scissors |
| Scissors | Paper | Rock |

The reusable function in `public/js/game-rules.js`:

```js
function determineOutcome(moves, playerIndex, computerIndex) {
  const n = moves.length;
  const distance = ((playerIndex - computerIndex) % n + n) % n;
  if (distance === 0) return 'DRAW';
  if (distance <= (n - 1) / 2) return 'WIN';
  return 'LOSE';
}
```

For `N = 5`, every move beats 2 moves and loses to 2 moves. For `N = 7`, every move beats 3 and loses to 3. Reordering moves in Settings immediately changes all winning relationships.

---

## 3. How HMAC Fairness Verification Works (Commit–Reveal)

The problem it solves: how can you trust that the computer picked its move *before* you clicked, instead of changing its mind after seeing your choice?

The formula is public and simple:

```
HMAC-SHA256(key = secret, message = computerMove)
```

1. **Commit (GET /api/game):** The server picks a random index with `crypto.randomInt(moves.length)`, generates a cryptographically random `secret = crypto.randomBytes(32).toString('hex')`, computes the HMAC of the chosen **move name** using that secret as the key, and sends **only the hex HMAC** and a `roundId` to the browser. The secret and the computer's move never leave the server.
2. **Player chooses (POST /api/play):** You send `{ roundId, playerMove }`. The server consumes (deletes) that round so it cannot be replayed.
3. **Reveal:** The server returns the original `computerMove`, `secret`, the outcome, and the original `hmac`.
4. **Independent verification:** Your browser recomputes `HMAC-SHA256(secret, computerMove)` locally with the **Web Crypto API** and compares it to the commitment shown *before* you played. A "Double-check on Server" button also calls `POST /api/verify` to recompute it independently on the server.

Because only the owner of `secret` could have produced that HMAC, and the secret was generated before your choice, the computer cannot alter its move afterward. You can also paste the displayed HMAC, revealed move, and secret into any external HMAC-SHA256 tool to verify it yourself.

---

## 4. Step-by-Step Setup

### Prerequisites
- [Node.js](https://nodejs.org/) 18 or newer (includes `npm`).

### Step 1 — Install dependencies
Open PowerShell in the project folder (`E:\discoard`) and run:

```powershell
npm install
```

### Step 2 — Start the server

```powershell
npm start
```

You should see:

```
Customizable RPS running at http://localhost:3000
```

### Step 3 — Open the app
Visit **http://localhost:3000** in your browser. (Use `localhost`, not `127.0.0.1`, if you want the browser's Web Crypto API to run clearest — both are secure contexts, so both work.)

### Step 4 — Run the automated tests (optional but recommended)

```powershell
npm test
```

The test suite checks default RPS, 5- and 7-move games, balanced rules, reordering, validation, random names, HMAC commit-reveal (no leaks, exact verification, tampering rejection, replay rejection), all API settings operations, WIN/LOSE/DRAW, and the help bot.

---

## 5. How to Test Each Feature Manually

| Feature | What to do | Expected result |
|---------|-----------|-----------------|
| Default game | Open the app | 3 moves: Rock, Paper, Scissors; 64-char HMAC displayed before you pick |
| Play a round | Click a move | WIN / LOSE / DRAW, both moves shown, "Play Again" button appears |
| HMAC verification | After playing, inspect the verification panel and click **Verify Commitment** | "✅ Commitment verified"; recomputed HMAC equals the original commitment |
| Tamper check | Click **Double-check on Server** | Server check also passes; tampering with the revealed move would fail |
| Add a move | Settings → type `Fire` → **Add**, or click **Random** | Meaningful random name (Osiris, Fire, Borg, Thunder, Water, Dragon, Shadow, Phoenix...), never "Untitled" |
| Remove a move | Settings → trash icon | Move disappears from the list |
| Edit a move | Settings → edit text in input → **Save Settings** | New name appears on the game board |
| Drag & drop reorder | Settings → drag a row (or use ↑ / ↓ on touch) | Order changes; **Rules** modal shows new winning relationships |
| Even number blocked | Try to save 2 or 4 moves | Red validation message: "The number of moves must be odd" |
| Fewer than 3 blocked | Remove moves until 2 remain and save | Red validation message: "You need at least 3 moves to play" |
| 5-move / 7-move game | Save 5 or 7 moves | Each move beats exactly half of the others; WIN / LOSE / DRAW all work |
| Responsive layout | Resize browser or use phone/tablet | Move grid switches from 4 → 3 → 2 columns, modals scroll cleanly |
| AI Help bot | Click **AI Help** and ask "What move wins against Osiris?", "Does Paper beat Rock?", "What moves can defeat Fire?", "What is the best possible strategy?" | Answers derived strictly from current moves and rules |

---

## 6. API Reference

| Method | Endpoint | Body | Purpose |
|--------|----------|------|---------|
| `GET` | `/api/game` | — | Start a new round; returns `roundId`, `hmac`, `moves` (no secret / computer move) |
| `POST` | `/api/play` | `{ roundId, playerMove }` | Reveal original move & secret, compute outcome, verify HMAC |
| `POST` | `/api/verify` | `{ hmac, secret, computerMove }` | Independently recompute and compare commitment |
| `GET` | `/api/settings` | — | Current move list and rule descriptions |
| `POST` | `/api/settings` | `{ moves: [...] }` | Validate (odd, ≥ 3, unique) and save new moves; returns a fresh round |
| `POST` | `/api/random-name` | `{ exclude: [...] }` | Random meaningful name not already used |
| `POST` | `/api/help` | `{ question }` | Optional rules assistant |

---

## 7. Uploading to GitHub

1. Create a free account at [github.com](https://github.com) and click **New repository**.
2. Name it e.g. `customizable-rps`, leave it **Public**, and do **not** add a README/license yet (we already have one).
3. In PowerShell inside `E:\discoard`, initialize and push:

```powershell
git init
git add .
git commit -m "Initial commit: Customizable RPS with dynamic rules and HMAC verification"
git branch -M main
git remote add origin https://github.com/<YOUR_USERNAME>/customizable-rps.git
git push -u origin main
```

4. Add a `.gitignore` so `node_modules` is never uploaded:

```text
node_modules/
.env
npm-debug.log*
```

Then run `git add .gitignore`, `git commit -m "Add gitignore"`, and `git push`.

---

## 8. Deploying Online (Free Options)

**Render (recommended for beginners):**
1. Push your project to GitHub (with `.gitignore` excluding `node_modules`).
2. Go to [render.com](https://render.com) → **New + → Web Service** → connect your repository.
3. Settings: Runtime `Node`, Build Command `npm install`, Start Command `npm start`, Instance Type `Free`.
4. Click **Create Web Service**. Render gives you a public `https://...onrender.com` URL. HTTPS is automatic, so browser Web Crypto verification works out of the box.

**Railway:** [railway.app](https://railway.app) → New Project → Deploy from GitHub repo → it detects `npm start` automatically.

**Important:** `PORT` is read from `process.env.PORT` with fallback `3000`, which is what Render/Railway/Fly expect. Because state is in memory, each server instance has its own move list — that's fine for a single-instance free deployment and requires no database.

---

## 9. Notes on Security & Limitations

- Secrets and pending computer moves exist **only in server memory** until reveal, and each round is deleted after it is played (or after 15 minutes).
- The HMAC key is the per-round secret itself, which makes the commitment **publicly verifiable** after reveal — that is intentional for a fairness game. Do not reuse this exact pattern for authentication tokens.
- Move names are shown with `textContent` in the browser (no HTML injection) and validated on the server.
- No registration, statistics, or persistent storage — restarting the server resets settings to Rock, Paper, Scissors.
