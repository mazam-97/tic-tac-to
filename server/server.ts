import { createServer } from "http";
import next from "next";
import WS, { WebSocketServer as WSServer } from "ws";

interface Game {
  id: string;
  players: WS[];
  playerNames: [string, string];
  board: Array<string | null>;
  currentPlayer: "X" | "O";
  winner: string | null;
  gameOver: boolean;
}

type LobbyClientInfo = {
  id: string;
  name: string;
  status: "available" | "busy";
};

const port = Number(process.env.PORT ?? 3001);
const dev = process.env.NODE_ENV !== "production";

const games: Record<string, Game> = {};
const clients = new Map<WS, LobbyClientInfo>();
const socketById = new Map<string, WS>();
const pendingInvites = new Map<string, string>(); // targetId -> fromId

const createId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

const safeSend = (ws: WS, payload: object) => {
  if (ws.readyState === WS.OPEN) {
    ws.send(JSON.stringify(payload));
  }
};

const broadcastOnlineUsers = () => {
  const availableUsers = Array.from(clients.values())
    .filter((client) => client.status === "available")
    .map((client) => ({ id: client.id, name: client.name }));

  clients.forEach((client, socket) => {
    const usersForClient = availableUsers.filter((user) => user.id !== client.id);
    safeSend(socket, { type: "online_users", users: usersForClient });
  });
};

const clearPendingInvitesForUser = (userId: string) => {
  pendingInvites.forEach((fromId, targetId) => {
    if (targetId === userId || fromId === userId) {
      pendingInvites.delete(targetId);
    }
  });
};

const checkWinner = (board: Array<string | null>): string | null => {
  const lines = [
    [0, 1, 2],
    [3, 4, 5],
    [6, 7, 8],
    [0, 3, 6],
    [1, 4, 7],
    [2, 5, 8],
    [0, 4, 8],
    [2, 4, 6],
  ];

  for (let i = 0; i < lines.length; i++) {
    const [a, b, c] = lines[i];
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return board[a];
    }
  }
  return null;
};

const startGame = (inviterId: string, inviteeId: string) => {
  const inviterSocket = socketById.get(inviterId);
  const inviteeSocket = socketById.get(inviteeId);
  if (!inviterSocket || !inviteeSocket) return;

  const inviter = clients.get(inviterSocket);
  const invitee = clients.get(inviteeSocket);
  if (!inviter || !invitee) return;
  if (inviter.status === "busy" || invitee.status === "busy") return;

  const gameId = createId();
  games[gameId] = {
    id: gameId,
    players: [inviterSocket, inviteeSocket],
    playerNames: [inviter.name, invitee.name],
    board: Array(9).fill(null),
    currentPlayer: "X",
    winner: null,
    gameOver: false,
  };

  inviter.status = "busy";
  invitee.status = "busy";
  (inviterSocket as WS & { gameId?: string }).gameId = gameId;
  (inviteeSocket as WS & { gameId?: string }).gameId = gameId;
  clearPendingInvitesForUser(inviterId);
  clearPendingInvitesForUser(inviteeId);

  safeSend(inviterSocket, { type: "start", player: "X", gameId, opponentName: invitee.name });
  safeSend(inviteeSocket, { type: "start", player: "O", gameId, opponentName: inviter.name });
  broadcastOnlineUsers();
};

const setupWsHandlers = (wss: WSServer) => {
  wss.on("connection", (ws) => {
    ws.on("message", (message) => {
      const data = JSON.parse(message.toString());

      switch (data.type) {
        case "join": {
          if (!data.name || typeof data.name !== "string" || !data.name.trim()) {
            safeSend(ws, { type: "error", message: "Please enter a valid name." });
            return;
          }
          if (clients.has(ws)) {
            safeSend(ws, { type: "error", message: "You are already connected." });
            return;
          }
          const id = createId();
          const name = data.name.trim();
          clients.set(ws, { id, name, status: "available" });
          socketById.set(id, ws);
          safeSend(ws, { type: "joined", id, name });
          broadcastOnlineUsers();
          return;
        }
        case "invite_request": {
          const requester = clients.get(ws);
          const targetId = data.targetId as string;
          const targetSocket = socketById.get(targetId);
          const targetClient = targetSocket ? clients.get(targetSocket) : null;

          if (!requester || requester.status !== "available") {
            safeSend(ws, { type: "error", message: "You are not available to invite right now." });
            return;
          }
          if (!targetSocket || !targetClient || targetClient.status !== "available") {
            safeSend(ws, { type: "error", message: "Selected player is no longer available." });
            broadcastOnlineUsers();
            return;
          }
          if (targetClient.id === requester.id) {
            safeSend(ws, { type: "error", message: "You cannot invite yourself." });
            return;
          }

          pendingInvites.set(targetClient.id, requester.id);
          safeSend(ws, { type: "invite_sent", toId: targetClient.id, toName: targetClient.name });
          safeSend(targetSocket, { type: "invite_received", fromId: requester.id, fromName: requester.name });
          return;
        }
        case "invite_response": {
          const responder = clients.get(ws);
          if (!responder) return;
          const fromId = data.fromId as string;
          const accepted = Boolean(data.accepted);
          if (pendingInvites.get(responder.id) !== fromId) {
            safeSend(ws, { type: "error", message: "Invite request expired." });
            return;
          }

          pendingInvites.delete(responder.id);
          const fromSocket = socketById.get(fromId);
          if (!fromSocket) {
            safeSend(ws, { type: "error", message: "Inviting player is no longer online." });
            return;
          }

          if (!accepted) {
            safeSend(fromSocket, { type: "invite_declined", byName: responder.name });
            safeSend(ws, { type: "invite_result", accepted: false, byName: responder.name });
            return;
          }

          startGame(fromId, responder.id);
          return;
        }
        case "move": {
          const game = games[data.gameId];
          if (game && !game.gameOver && game.currentPlayer === data.player && game.board[data.index] === null) {
            game.board[data.index] = data.player;
            game.currentPlayer = data.player === "X" ? "O" : "X";
            const winner = checkWinner(game.board);
            if (winner) {
              game.winner = winner;
              game.gameOver = true;
            } else if (game.board.every((cell) => cell !== null)) {
              game.gameOver = true;
            }

            game.players.forEach((playerSocket, idx) => {
              const opponentName = game.playerNames[idx === 0 ? 1 : 0];
              safeSend(playerSocket, {
                type: "update",
                board: game.board,
                currentPlayer: game.currentPlayer,
                winner: game.winner,
                gameOver: game.gameOver,
                opponentName,
              });
            });
          }
          return;
        }
        case "reset": {
          const resetGame = games[data.gameId];
          if (resetGame) {
            resetGame.board = Array(9).fill(null);
            resetGame.currentPlayer = "X";
            resetGame.winner = null;
            resetGame.gameOver = false;

            resetGame.players.forEach((playerSocket, idx) => {
              const opponentName = resetGame.playerNames[idx === 0 ? 1 : 0];
              safeSend(playerSocket, {
                type: "update",
                board: resetGame.board,
                currentPlayer: resetGame.currentPlayer,
                winner: resetGame.winner,
                gameOver: resetGame.gameOver,
                opponentName,
              });
            });
          }
          return;
        }
        default:
          return;
      }
    });

    ws.on("close", () => {
      const client = clients.get(ws);
      if (!client) return;
      clearPendingInvitesForUser(client.id);

      const gameId = (ws as WS & { gameId?: string }).gameId;
      if (gameId && games[gameId]) {
        const game = games[gameId];
        const disconnectedIndex = game.players.findIndex((player) => player === ws);
        const otherIndex = disconnectedIndex === 0 ? 1 : 0;
        const otherSocket = game.players[otherIndex];
        const otherClient = clients.get(otherSocket);

        if (otherClient) {
          otherClient.status = "available";
          (otherSocket as WS & { gameId?: string }).gameId = undefined;
          safeSend(otherSocket, {
            type: "opponent_left",
            message: `${client.name} disconnected. You are back in the lobby.`,
          });
        }

        delete games[gameId];
      }

      clients.delete(ws);
      socketById.delete(client.id);
      broadcastOnlineUsers();
    });
  });
};

const app = next({ dev });
const handler = app.getRequestHandler();

app.prepare().then(() => {
  const server = createServer((req, res) => {
    handler(req, res);
  });

  const wss = new WSServer({ noServer: true });
  setupWsHandlers(wss);

  server.on("upgrade", (request, socket, head) => {
    if (request.url !== "/ws") {
      socket.destroy();
      return;
    }

    wss.handleUpgrade(request, socket, head, (websocket) => {
      wss.emit("connection", websocket, request);
    });
  });

  server.listen(port, () => {
    console.log(`> Ready on http://localhost:${port}`);
    console.log(`> WebSocket endpoint ws://localhost:${port}/ws`);
  });
});
