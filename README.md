# Rival Tides

A sea trading game for 1 to 8 players, in the browser. Buy goods where they are cheap, sell them where they are expensive, fight pirates and each other, and be the richest captain when the year ends.

It follows the style of classic sea trading games such as Tradewinds 2. The name, ports, characters, art, sounds and code are its own.

All sound and music is made in the browser by `public/sound.js`, with no audio files. The **Sound** button goes round three settings: everything, no music, and muted.

![Port Cinder at sunset, under its volcano](screenshots/volcano.png)

| | |
|---|---|
| ![High Lantern at night](screenshots/night.png) | ![Thornwick in autumn](screenshots/autumn.png) |
| Every island has its own light and weather. | Up to eight captains share one live world. |
| ![A battle with three pirate ships](screenshots/battle.png) | ![The sea chart](screenshots/map.png) |
| Fight pirates, or each other. | Pick a harbour and set sail. |
| ![The captain creator](screenshots/captain.png) | ![The market](screenshots/market.png) |
| Make your own captain. | Buy cheap, sell where it costs more. |

It plays on phones too:

<img src="screenshots/phone.png" width="260" alt="Sailing with the thumb stick on a phone">

## Start it

You need [Node.js](https://nodejs.org) 22 or newer. There is nothing to install.

```bash
npm start
```

Open http://localhost:8822, type a name and press **Create game**.

## Play with friends

- **Same Wi-Fi:** the start-up message shows a "Same Wi-Fi" address. Friends open it and type your four-letter game code, or you send them the **Invite** link (open the game yourself from the Wi-Fi address first, so the link works for them).
- **Over the internet:** put this folder on any host that runs Node and supports WebSockets. Set the `PORT` it asks for.

If your connection drops, open the page again and you get your seat back. Games live in memory, so restarting the server ends them.

## Play online with friends

1. Start the game: `npm start`
2. In a second terminal, start the public link: `caffeinate -i cloudflared tunnel --url http://localhost:8822`
3. Open the `https://….trycloudflare.com` address it prints, create a game and press **Invite**.

The address changes every time step 2 runs. Friends can play while both commands are running and the Mac is awake. Press Ctrl+C in the second terminal to take the game offline.

## How to play

The game guides you through your first trip, your first governor's task and your first battle, and points at each thing to click. Press **Guide** on the left to see it again.

1. Click the **Market** and buy something marked *cheap here*.
2. Click **Set sail**, pick a harbour, and press **Sail here**. Or steer the ship yourself with WASD, the arrow keys or the thumb stick on a phone, and sail into a red square to dock.
3. Sell where the good is *expensive*. **Prices** remembers what you saw at each harbour.
4. Buy bigger ships and more cannons at a **Shipyard**.

| Place | What it does |
|---|---|
| Market | Prices are shared. Heavy buying raises them for everyone, heavy selling lowers them. |
| Tavern | Buy a round to hear a true tip about prices. |
| Governor | Ask for a task, then take the goods to the island the governor names. You have one task at a time, it is yours alone, and it has no time limit. |
| Shipyard | Repairs, cannons, fire pots, chain shot and ships. |
| Bank | Gold here cannot be plundered. |
| Moneylender | Loans. Debt grows 6% each month. |
| Warehouse | Stores 300 crates in that harbour. |

**Battles.** Your cannons fire by themselves. Click a ship to aim at it. Fire pots burn every enemy, chain shot hurts and slows one. Once a ship is half sunk, **Board** can take it at once, with goods from its hold, but a failed try damages your ship. Press **Flee** to run. The button shows your chance.

**Other captains.** Click a name or a ship. At sea and close by, you can attack. You can also make a pact, put a bounty on someone, give gold in port, or click a battle nearby to join it. If you are sunk you lose a quarter of your cash and half your cargo, but never your ship or your bank account.

**Leaving and playing again.** If you press **Leave**, a first mate sails your ship. Open the same game in the same browser to take it back. When the year ends, **Play again together** opens a new game for the same friends. The host can change the length and the computer captains there.

**The last month.** In December every governor's task pays double, and the crown puts a bounty on the richest captain. Sink them to collect it.

**On a phone** the whole game fits one screen. The bar at the top shows your cash, hull, cargo, place and time. The buttons at the bottom open everything else.

**Black rum** pays the most, but one harbour each month seizes it.

## Tests

```bash
npm test
```

## Files

- `server.js` serves the page and runs the games. `src/game.js` holds the rules. `src/ws.js` is the network link.
- `public/shared.js` holds goods, harbours, ships and prices. Change the numbers there to tune the game.
- `public/art.js` draws every picture. `public/battle.js` draws battles. `public/app.js` runs the screens. `public/guide.js` holds the guided first trip. `public/art.js` holds the drawings, `public/pixel.js` turns them into pixel art, and `tools/make-font.mjs` builds the pixel font.

## Your captain

Click **Change your captain** on the start page. Pick a woman, a man or in between, then skin, hair, hair colour, beard, hat, marks and coat. There are 12 ready-made captains, and **Surprise me** picks for you. Everyone in the game sees the captain you made.

`public/faces.js` draws the faces. `public/scenes.js` moves the view between islands, the map and battles.

## Looks

The start screen has four looks. **Real light** is the normal one. Its pictures are in `public/art`. They come from 3D scenes with real sun, shadow and reflections, turned into pixels.

To change those pictures, edit the files in `tools/studio`, run `node tools/studio/serve.mjs`, open http://localhost:8840, and run `studio.all()` in the browser console. It saves every picture again in about 20 seconds.
