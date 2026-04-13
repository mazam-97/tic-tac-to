"use client";

import { useRef, useState } from "react";
import { signIn, signOut, useSession } from "next-auth/react";
import Block from "@/components/Block";

type Board = Array<string | null>;
type OnlineUser = { id: string; name: string };
type Invite = { fromId: string; fromName: string };
type WinLine = { x1: number; y1: number; x2: number; y2: number };

const winnerCondition = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [2, 4, 6],
  [0, 4, 8],
];

const initialBoard: Board = Array(9).fill(null);
const onlineServerUrl = process.env.NEXT_PUBLIC_WEBSOCKET_URL;

const toWebSocketUrl = (value: string) => {
  if (value.startsWith("https://")) return value.replace("https://", "wss://");
  if (value.startsWith("http://")) return value.replace("http://", "ws://");
  return value;
};

export default function Home() {
  const { data: session, status: authStatus } = useSession();
  const [squares, setSquares] = useState<Board>(initialBoard);
  const [isX, setIsX] = useState(true);
  const [isPlayersTurn, setIsPlayersTurn] = useState(true);
  const [showStartScreen, setShowStartScreen] = useState(true);
  const [singlePlayer, setSinglePlayer] = useState(false);
  const [, setDoublePlayer] = useState(false);
  const [onlinePlayer, setOnlinePlayer] = useState(false);
  const [toss, setToss] = useState(false);
  const [tossResult, setTossResult] = useState("");
  const [winningLine, setWinningLine] = useState<number[] | null>(null);
  const [gameResult, setGameResult] = useState("");
  const [winner, setWinner] = useState<string | null>(null);
  const [ws, setWs] = useState<WebSocket | null>(null);
  const [gameId, setGameId] = useState<string | null>(null);
  const [player, setPlayer] = useState<"X" | "O" | null>(null);
  const [onlineUsers, setOnlineUsers] = useState<OnlineUser[]>([]);
  const [onlineStatus, setOnlineStatus] = useState("");
  const [isAuthenticatedOnline, setIsAuthenticatedOnline] = useState(false);
  const [incomingInvite, setIncomingInvite] = useState<Invite | null>(null);
  const [pendingInviteTo, setPendingInviteTo] = useState<string | null>(null);
  const [pendingInviteName, setPendingInviteName] = useState("");
  const [opponentName, setOpponentName] = useState("");
  const [isConnectingOnline, setIsConnectingOnline] = useState(false);
  const playerRef = useRef<"X" | "O" | null>(null);
  const isSignedIn = authStatus === "authenticated";
  const sessionPlayerName = session?.user?.name?.trim() || "";

  const getWinLine = (line: number[] | null): WinLine | null => {
    if (!line) return null;
    const [a, b, c] = line;
    if (a === 0 && b === 1 && c === 2) return { x1: 0, y1: 16.67, x2: 100, y2: 16.67 };
    if (a === 3 && b === 4 && c === 5) return { x1: 0, y1: 50, x2: 100, y2: 50 };
    if (a === 6 && b === 7 && c === 8) return { x1: 0, y1: 83.33, x2: 100, y2: 83.33 };
    if (a === 0 && b === 3 && c === 6) return { x1: 16.67, y1: 0, x2: 16.67, y2: 100 };
    if (a === 1 && b === 4 && c === 7) return { x1: 50, y1: 0, x2: 50, y2: 100 };
    if (a === 2 && b === 5 && c === 8) return { x1: 83.33, y1: 0, x2: 83.33, y2: 100 };
    if (a === 0 && b === 4 && c === 8) return { x1: 16.67, y1: 16.67, x2: 83.33, y2: 83.33 };
    if (a === 2 && b === 4 && c === 6) return { x1: 83.33, y1: 16.67, x2: 16.67, y2: 83.33 };
    return null;
  };

  const calculateWinner = (board: Board): string | null => {
    for (let i = 0; i < winnerCondition.length; i++) {
      const [a, b, c] = winnerCondition[i];
      if (board[a] !== null && board[a] === board[b] && board[a] === board[c]) {
        return board[a];
      }
    }
    return null;
  };

  const getWinningLine = (board: Board): number[] | null => {
    for (let i = 0; i < winnerCondition.length; i++) {
      const [a, b, c] = winnerCondition[i];
      if (board[a] !== null && board[a] === board[b] && board[a] === board[c]) {
        return [a, b, c];
      }
    }
    return null;
  };

  const isBoardFull = (board: Board) => board.every((cell) => cell !== null);

  const minimax = (board: Board, isComputer: boolean): { score: number; move?: number } => {
    const boardWinner = calculateWinner(board);
    if (boardWinner === "X") return { score: 1 };
    if (boardWinner === "0") return { score: -1 };
    if (isBoardFull(board)) return { score: 0 };

    if (isComputer) {
      let best = { score: -Infinity, move: -1 };
      for (let i = 0; i < board.length; i++) {
        if (board[i] === null) {
          board[i] = "X";
          const result = minimax(board, false);
          board[i] = null;
          if (result.score > best.score) {
            best = { score: result.score, move: i };
          }
        }
      }
      return best;
    }

    let best = { score: Infinity, move: -1 };
    for (let i = 0; i < board.length; i++) {
      if (board[i] === null) {
        board[i] = "0";
        const result = minimax(board, true);
        board[i] = null;
        if (result.score < best.score) {
          best = { score: result.score, move: i };
        }
      }
    }
    return best;
  };

  const getBestComputerMove = (board: Board) => {
    let bestScore = -Infinity;
    let bestMoves: number[] = [];
    for (let i = 0; i < board.length; i++) {
      if (board[i] === null) {
        const copy = [...board];
        copy[i] = "X";
        const score = minimax(copy, false).score;
        if (score > bestScore) {
          bestScore = score;
          bestMoves = [i];
        } else if (score === bestScore) {
          bestMoves.push(i);
        }
      }
    }
    return bestMoves[Math.floor(Math.random() * bestMoves.length)];
  };

  const makeComputerMove = (board: Board) => {
    const bestMove = getBestComputerMove(board);
    if (bestMove === undefined || bestMove < 0) return board;
    const nextSquares = [...board];
    nextSquares[bestMove] = "X";
    return nextSquares;
  };

  const playWithComputer = () => {
    setToss(false);
    setTossResult("");
    setGameResult("");
    setSquares(initialBoard);
    setIsPlayersTurn(true);
    setShowStartScreen(false);
    setSinglePlayer(true);
    setDoublePlayer(false);
    setOnlinePlayer(false);
  };

  const playWithAnotherPlayer = () => {
    setToss(true);
    setGameResult("");
    setSquares(initialBoard);
    setIsX(true);
    setShowStartScreen(false);
    setDoublePlayer(true);
    setSinglePlayer(false);
    setOnlinePlayer(false);
  };

  const playOnline = () => {
    if (!isSignedIn) {
      void signIn("google", { callbackUrl: window.location.href }, { prompt: "select_account" });
      return;
    }

    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
      ws.close();
    }
    setWs(null);
    setGameResult("");
    setSquares(initialBoard);
    setWinningLine(null);
    setWinner(null);
    setPlayer(null);
    playerRef.current = null;
    setGameId(null);
    setOnlineUsers([]);
    setIncomingInvite(null);
    setPendingInviteTo(null);
    setPendingInviteName("");
    setOnlineStatus(isSignedIn ? "Join the lobby to start matchmaking." : "Sign in to play online multiplayer.");
    setIsAuthenticatedOnline(false);
    setOpponentName("");
    setShowStartScreen(false);
    setOnlinePlayer(true);
    setSinglePlayer(false);
    setDoublePlayer(false);
    setToss(false);
  };

  const connectToOnlineLobby = async () => {
    if (!isSignedIn || !sessionPlayerName) {
      setOnlineStatus("Please sign in before joining the online lobby.");
      return;
    }
    if (isConnectingOnline) return;
    setIsConnectingOnline(true);

    let wsAuthToken = "";
    try {
      const response = await fetch("/api/ws-token");
      if (!response.ok) {
        setIsConnectingOnline(false);
        setOnlineStatus("Authentication expired. Please sign in again.");
        return;
      }
      const payload = (await response.json()) as { token?: string };
      wsAuthToken = payload.token?.trim() || "";
      if (!wsAuthToken) {
        setIsConnectingOnline(false);
        setOnlineStatus("Unable to create a multiplayer auth token.");
        return;
      }
    } catch {
      setIsConnectingOnline(false);
      setOnlineStatus("Unable to authenticate right now. Please retry.");
      return;
    }

    const websocketUrl = onlineServerUrl?.trim() || "http://localhost:3001";

    const websocket = new WebSocket(toWebSocketUrl(websocketUrl));
    setWs(websocket);

    websocket.onopen = () => {
      setIsConnectingOnline(false);
      setOnlineStatus("Connected. Authenticating...");
      websocket.send(
        JSON.stringify({
          type: "authenticate",
          token: wsAuthToken,
        }),
      );
    };

    websocket.onmessage = (event) => {
      const data = JSON.parse(event.data as string);
      switch (data.type) {
        case "authenticated":
          setIsAuthenticatedOnline(true);
          setOnlineStatus("Authenticated. Joining lobby...");
          websocket.send(JSON.stringify({ type: "join", name: sessionPlayerName }));
          break;
        case "authentication_failed":
          setIsAuthenticatedOnline(false);
          setOnlineStatus(data.message || "Authentication failed. Please check your token.");
          websocket.close();
          break;
        case "joined":
          setOnlineStatus(`Welcome ${data.name}. Send a request to start playing.`);
          break;
        case "online_users":
          setOnlineUsers(data.users || []);
          break;
        case "invite_sent":
          setPendingInviteTo(data.toId);
          setPendingInviteName(data.toName || "");
          if (data.toName) setOpponentName(data.toName);
          setOnlineStatus(`Invite sent to ${data.toName}. Waiting for response...`);
          break;
        case "invite_received":
          setIncomingInvite({ fromId: data.fromId, fromName: data.fromName });
          if (data.fromName) setOpponentName(data.fromName);
          setOnlineStatus(`${data.fromName} invited you to play.`);
          break;
        case "invite_declined":
          setPendingInviteTo(null);
          setPendingInviteName("");
          setOnlineStatus(`${data.byName} declined your invite.`);
          break;
        case "invite_result":
          setIncomingInvite(null);
          if (!data.accepted) {
            setOnlineStatus(`You declined ${data.byName}'s invite.`);
          }
          break;
        case "start":
          playerRef.current = data.player;
          setPlayer(data.player);
          setGameId(data.gameId);
          setOpponentName(data.opponentName || pendingInviteName || incomingInvite?.fromName || "Opponent");
          setSquares(initialBoard);
          setWinningLine(null);
          setWinner(null);
          setGameResult("");
          setIncomingInvite(null);
          setPendingInviteTo(null);
          setPendingInviteName("");
          setOnlineStatus(`Match started with ${data.opponentName || "opponent"}.`);
          setIsPlayersTurn(data.player === "X");
          break;
        case "update":
          if (data.opponentName) {
            setOpponentName(data.opponentName);
          }
          setSquares(data.board);
          setIsPlayersTurn(data.currentPlayer === playerRef.current);
          if (data.winner) {
            setWinner(data.winner);
            const activeOpponentName = data.opponentName || opponentName || "Opponent";
            setGameResult(
              data.winner === playerRef.current
                ? `You won against ${activeOpponentName}`
                : `${activeOpponentName} wins`,
            );
            setWinningLine(getWinningLine(data.board));
          } else if (data.gameOver) {
            setGameResult(`Draw with ${opponentName || "Opponent"}`);
          }
          break;
        case "opponent_left":
          setPlayer(null);
          playerRef.current = null;
          setGameId(null);
          setSquares(initialBoard);
          setWinningLine(null);
          setWinner(null);
          setGameResult("");
          setOpponentName("");
          setIsPlayersTurn(false);
          setOnlineStatus(data.message || "Opponent left. You are back in the lobby.");
          break;
        case "error":
          if (data.code === "UNAUTHENTICATED") {
            setIsAuthenticatedOnline(false);
          }
          setOnlineStatus(data.message || "Something went wrong.");
          setPendingInviteTo(null);
          break;
      }
    };

    websocket.onerror = () => {
      setIsConnectingOnline(false);
      setWs(null);
      setOnlineStatus("Failed to connect to server. Please try again.");
      websocket.close();
    };

    websocket.onclose = () => {
      setIsConnectingOnline(false);
      setWs(null);
      setPlayer(null);
      playerRef.current = null;
      setGameId(null);
      setOnlineUsers([]);
      setIncomingInvite(null);
      setPendingInviteTo(null);
      setPendingInviteName("");
      setOpponentName("");
      setIsAuthenticatedOnline(false);
      setOnlineStatus("Disconnected from online server.");
    };
  };

  const sendInvite = (targetId: string) => {
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      setOnlineStatus("Connection is not ready.");
      return;
    }
    ws.send(JSON.stringify({ type: "invite_request", targetId }));
  };

  const respondInvite = (accepted: boolean) => {
    if (!incomingInvite || !ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify({ type: "invite_response", fromId: incomingInvite.fromId, accepted }));
    if (!accepted) setIncomingInvite(null);
  };

  const playSinglePlayer = (index: number) => {
    if (!isPlayersTurn || squares[index] !== null) return;

    setIsPlayersTurn(false);
    const playerSquares = [...squares];
    playerSquares[index] = "0";
    setSquares(playerSquares);

    if (calculateWinner(playerSquares) === "0") {
      setWinningLine(getWinningLine(playerSquares));
      setWinner("0");
      setGameResult("You won");
      return;
    }

    if (isBoardFull(playerSquares)) {
      setGameResult("It's a draw");
      return;
    }

    setTimeout(() => {
      const nextSquares = makeComputerMove(playerSquares);
      setSquares(nextSquares);
      setIsPlayersTurn(true);

      if (calculateWinner(nextSquares) === "X") {
        setWinningLine(getWinningLine(nextSquares));
        setWinner("X");
        setGameResult("Computer wins");
        return;
      }

      if (isBoardFull(nextSquares)) setGameResult("It's a draw");
    }, 200);
  };

  const playDoublePlayer = (index: number) => {
    const squaresCopy = [...squares];
    squaresCopy[index] = isX ? "X" : "0";
    setSquares(squaresCopy);
    setIsX(!isX);

    const win = calculateWinner(squaresCopy);
    if (win === "X") {
      setWinningLine(getWinningLine(squaresCopy));
      setWinner("X");
      setGameResult("Player X won");
      return;
    }
    if (win === "0") {
      setWinningLine(getWinningLine(squaresCopy));
      setWinner("0");
      setGameResult("Player O won");
      return;
    }
    if (isBoardFull(squaresCopy)) setGameResult("Match drawn");
  };

  const handleMove = (index: number) => {
    if (winningLine || gameResult) return;
    if (squares[index] !== null) return;
    if (onlinePlayer) {
      if (!isPlayersTurn) return;
      if (!ws || ws.readyState !== WebSocket.OPEN || !gameId || !player) return;
      ws.send(JSON.stringify({ type: "move", index, player, gameId }));
    } else if (singlePlayer) {
      if (!isPlayersTurn) return;
      playSinglePlayer(index);
    } else {
      playDoublePlayer(index);
    }
  };

  const onReset = () => {
    setWinningLine(null);
    setGameResult("");
    setWinner(null);
    if (onlinePlayer) {
      if (ws && ws.readyState === WebSocket.OPEN && gameId) {
        ws.send(JSON.stringify({ type: "reset", gameId }));
      }
    } else if (singlePlayer) {
      setSquares(initialBoard);
      setToss(false);
      setTossResult("");
      setIsPlayersTurn(true);
    } else {
      setSquares(initialBoard);
      setIsX(true);
    }
  };

  const performToss = () => {
    const computerWon = Math.random() < 0.5;
    const result = computerWon ? "Computer won the toss" : "Player won the toss";
    setTossResult(result);
    setIsPlayersTurn(!computerWon);

    setTimeout(() => {
      setTossResult(result);
      setToss(true);
      if (computerWon) {
        const nextSquares = makeComputerMove(initialBoard);
        setSquares(nextSquares);
        setIsPlayersTurn(true);
      } else {
        setSquares(initialBoard);
      }
    }, 1000);
  };

  const winLine = getWinLine(winningLine);
  const activeOpponentName = opponentName || pendingInviteName || incomingInvite?.fromName || "Opponent";

  return (
    <div className="app-shell">
      {showStartScreen ? (
        <div className="hero">
          <h1 className="title">Tic Tac Toe</h1>
          <p className="subtitle">
            Pick a game mode: Single Player, Two Player, or Online Multiplayer.
          </p>
          <div className="mode-buttons">
            <button className="mode-button" onClick={playWithComputer}>
              Single Player
            </button>
            <button className="mode-button" onClick={playWithAnotherPlayer}>
              Two Player
            </button>
            <button className="mode-button" onClick={playOnline}>
              Online Multiplayer
            </button>
          </div>
        </div>
      ) : (
        <>
          {onlinePlayer && !gameId && (
            <div className="status-card">
              <h2 className="status-title">Online Lobby</h2>
              {!ws ? (
                <>
                  {!isSignedIn ? (
                    <>
                      <button
                        className="action-button"
                        onClick={() => void signIn("google", { callbackUrl: window.location.href }, { prompt: "select_account" })}
                      >
                        Continue with Google
                      </button>
                    </>
                  ) : (
                    <>
                      <p className="status-message">Signed in as {sessionPlayerName}.</p>
                      <div className="mode-buttons">
                        <button className="action-button" onClick={() => void connectToOnlineLobby()} disabled={isConnectingOnline}>
                          {isConnectingOnline ? "Connecting..." : "Join Lobby"}
                        </button>
                        <button
                          className="mode-button secondary"
                          onClick={() => {
                            void signOut({ redirect: false });
                            setOnlineStatus("Signed out. Sign in again to play online.");
                          }}
                        >
                          Sign Out
                        </button>
                      </div>
                    </>
                  )}
                </>
              ) : (
                <>
                  <p className="status-message">
                    {onlineStatus || (isAuthenticatedOnline ? "Choose an online player to invite." : "Authenticating...")}
                  </p>
                  {incomingInvite && (
                    <div className="invite-panel">
                      <p className="status-message">{incomingInvite.fromName} wants to play with you.</p>
                      <div className="mode-buttons">
                        <button className="action-button" onClick={() => respondInvite(true)}>
                          Accept
                        </button>
                        <button className="mode-button secondary" onClick={() => respondInvite(false)}>
                          Decline
                        </button>
                      </div>
                    </div>
                  )}
                  <div className="online-users">
                    <h3 className="status-title">Available Online Players</h3>
                    {onlineUsers.length === 0 ? (
                      <p className="status-message">No players available right now.</p>
                    ) : (
                      onlineUsers.map((user) => (
                        <div className="online-user-row" key={user.id}>
                          <span>{user.name}</span>
                          <button
                            className="mode-button"
                            onClick={() => sendInvite(user.id)}
                            disabled={Boolean(pendingInviteTo)}
                          >
                            {pendingInviteTo === user.id ? "Requested" : "Invite"}
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {singlePlayer && !toss && (
            <div className="status-card">
              <h2 className="status-title">Toss For First Move</h2>
              {tossResult === "" ? (
                <button className="action-button" onClick={performToss}>
                  Toss
                </button>
              ) : (
                <p className="status-message">{tossResult}</p>
              )}
            </div>
          )}

          {(toss || (onlinePlayer && Boolean(gameId))) && (
            <div className="board-shell" style={{ position: "relative" }}>
              {onlinePlayer && (
                <div className="status-turn">
                  {sessionPlayerName || "You"} ({player}) vs {activeOpponentName}
                </div>
              )}
              <div className="board-container">
                <div className="board">
                  <div className="box">
                    <Block value={squares[0]} onClick={() => handleMove(0)} id="0" isWinning={winningLine?.includes(0)} winner={winner} />
                    <Block value={squares[1]} onClick={() => handleMove(1)} id="1" isWinning={winningLine?.includes(1)} winner={winner} />
                    <Block value={squares[2]} onClick={() => handleMove(2)} id="2" isWinning={winningLine?.includes(2)} winner={winner} />
                  </div>
                  <div className="box">
                    <Block value={squares[3]} onClick={() => handleMove(3)} id="3" isWinning={winningLine?.includes(3)} winner={winner} />
                    <Block value={squares[4]} onClick={() => handleMove(4)} id="4" isWinning={winningLine?.includes(4)} winner={winner} />
                    <Block value={squares[5]} onClick={() => handleMove(5)} id="5" isWinning={winningLine?.includes(5)} winner={winner} />
                  </div>
                  <div className="box">
                    <Block value={squares[6]} onClick={() => handleMove(6)} id="6" isWinning={winningLine?.includes(6)} winner={winner} />
                    <Block value={squares[7]} onClick={() => handleMove(7)} id="7" isWinning={winningLine?.includes(7)} winner={winner} />
                    <Block value={squares[8]} onClick={() => handleMove(8)} id="8" isWinning={winningLine?.includes(8)} winner={winner} />
                  </div>
                </div>
                {winLine && (
                  <svg
                    className="win-line-svg"
                    style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", pointerEvents: "none", zIndex: 10 }}
                    viewBox="0 0 100 100"
                  >
                    <line
                      x1={winLine.x1}
                      y1={winLine.y1}
                      x2={winLine.x2}
                      y2={winLine.y2}
                      stroke={winner === "X" ? "#3b82f6" : "#ef4444"}
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeDasharray="100"
                      strokeDashoffset="100"
                    />
                  </svg>
                )}
              </div>

              <div className="board-footer">
                {winningLine || gameResult ? (
                  <div className="status-banner">
                    <span>{gameResult || "Game over"}</span>
                    <button className="reset-button secondary" onClick={onReset}>
                      Play Again
                    </button>
                  </div>
                ) : (
                  <>
                    <button className="reset-button" onClick={onReset}>
                      Reset
                    </button>
                    {!singlePlayer && !onlinePlayer && !gameResult && (
                      <div className="status-turn">Player {isX ? "X" : "O"}&#39;s turn</div>
                    )}
                    {onlinePlayer && !gameResult && (
                      <div className="status-turn">
                        Opponent: {activeOpponentName} |{" "}
                        {isPlayersTurn ? `${sessionPlayerName || "You"}'s turn` : `${activeOpponentName}'s turn`}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
