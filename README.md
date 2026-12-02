# GeoGebra Together

Real-time collaborative GeoGebra. Open the page, click **Copy invite link**, send it to a friend, and you both edit the same construction live.

## Files

- `server.js`: small Node server. Serves the page, keeps each room's latest state, and relays changes.
- `public/index.html`: the page. Embeds the official GeoGebra app and syncs it.
- `package.json`: project info and the one dependency (`ws`).

## Test on your PC

1. Install Node.js (LTS) from nodejs.org.
2. In this folder: `npm install`, then `npm start`.
3. Open http://localhost:3000. Click **Copy invite link** and open the link in a second tab. Draw in one tab and watch the other.

## Put it online (Render, free)

1. Create a GitHub repo and upload `server.js`, `package.json`, `package-lock.json`, `README.md` and the `public` folder (not `node_modules`).
2. On render.com, sign in with GitHub, then **New → Web Service** and pick the repo.
   - Language: Node
   - Build command: `npm install`
   - Start command: `npm start`
   - Instance type: Free
3. Wait for the deploy, then open `https://<your-app>.onrender.com`.
4. Click **Copy invite link** and send it to your friend.

A free Render server sleeps after ~15 minutes with nobody on the page, so the first load can take 30-60 s. While the page is open it keeps the server awake.

## How syncing works

- Every finished action (tool use, Algebra input, end of a drag, spreadsheet edit) sends the shared state to the room. Others swap it in but keep their own zoom, open tabs and layout.
- Shared: all objects, Algebra, spreadsheet cells and their formatting, the Table of values (columns and range), CAS cells, 3D objects, colors and styles.
- Not shared: zoom and view position, which tabs are open, column widths, app settings, undo.
- While you drag a free object, its position streams every ~40 ms so your friend sees it move.
- People who join late get the current state.
- If you edit while disconnected, your changes are shared automatically when you reconnect.
- If the server restarts and forgets a room, whoever still has the page open re-shares it.
- If two people act at the same moment, the last finished action wins. **Push my version** forces your copy onto everyone.
- Add `&app=classic` to a room link for the old GeoGebra Classic layout.

## Safety

- JavaScript scripts inside objects are removed from anything received from other people, so nobody in a room can run code in your browser. GeoGebraScript is still allowed.
- Room codes are 8 random characters, so they're hard to guess. Anyone who has the link can edit.
- The server allows at most 200 rooms and 20 people per room.
