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

Configure NextAuth secret (required for authenticated sessions):

```bash
echo "AUTH_SECRET=replace-with-a-long-random-secret" >> .env.local
```

Configure Google OAuth credentials:

```bash
echo "GOOGLE_CLIENT_ID=your-google-client-id" >> .env.local
echo "GOOGLE_CLIENT_SECRET=your-google-client-secret" >> .env.local
```

Online multiplayer now requires NextAuth sign-in first. After sign-in, the app mints a short-lived JWT from `/api/ws-token` and sends it in the WebSocket `authenticate` event.

Your WebSocket backend should verify this JWT with the same `AUTH_SECRET`.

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
