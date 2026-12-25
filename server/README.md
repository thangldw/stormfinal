# Daily leaderboard

A small Cloudflare Worker with a D1 database. It stores, for 30 days: the day, a hash of a random number made in the player's browser, the name the player typed, the score, the stars, the help level and the touchdown rate. It stores no address, and request logs are off.

```sh
cd server
wrangler d1 create stormfinal-board          # put the id it prints into wrangler.jsonc
wrangler d1 execute stormfinal-board --remote --file schema.sql
wrangler deploy                              # put the address it prints into src/board.js
```

Remove a name: `wrangler d1 execute stormfinal-board --remote --command "DELETE FROM scores WHERE name = '…'"`.

The server works each score out again from its parts, takes one best score per player and day, and limits how often an address may write. The flight itself is not sent, so a determined cheat can still invent a good landing.
