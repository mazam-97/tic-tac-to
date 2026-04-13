# Next.js Tic Tac Toe (TypeScript)

Standalone Next.js + TypeScript version of Tic Tac Toe with:

- Single player mode (minimax computer)
- Local two player mode
- Online lobby with names
- Available online users list
- Invite request and accept/decline flow
- Match starts only after invite acceptance
- Opponent name displayed during game and in game results

## Run

Install dependencies:

```bash
npm install
```

Configure the online WebSocket backend:

```bash
echo "NEXT_PUBLIC_WEBSOCKET_URL=https://tic-tac-to-ws.onrender.com" > .env.local
```

Start the app:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

For production:

```bash
npm run build
npm run start
```
