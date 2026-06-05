import cors from "cors";
import { randomInt } from "crypto";
import express, { type Request, type Response } from "express";
import http from "http";
import WebSocket, { WebSocketServer, type RawData } from "ws";
import questionsData from "../questions.json";
import { getSong, searchGenius, type GeniusSearchHit } from "./api";
import Queue from "./queue";

type Question = {
  question: string;
};

type QueueEntry = {
  id: string;
  socket: WebSocket;
};

type MatchPlayer = {
  socket: WebSocket;
  id: string;
  ready: boolean;
};

type MatchState = {
  players: [MatchPlayer, MatchPlayer];
  turn: number;
  answer_chain: Question[];
};

type JoinMessage = {
  type: "join";
  playerId: string;
};

type ReadyMessage = {
  type: "ready";
  matchId: number;
  playerId: string;
};

type AnswerMessage = {
  type: "answer";
  matchId: number;
  playerId: string;
  songId: number;
};

type QueryMessage = {
  type: "query";
  playerId: string;
  query_string: string;
};

type ClientMessage = JoinMessage | ReadyMessage | AnswerMessage | QueryMessage;

const isObject = (value: unknown): value is Record<string, unknown> => {
  return typeof value === "object" && value !== null;
};

const isClientMessage = (value: unknown): value is ClientMessage => {
  if (!isObject(value) || typeof value.type !== "string") {
    return false;
  }

  switch (value.type) {
    case "join":
      return typeof value.playerId === "string";
    case "ready":
      return (
        typeof value.playerId === "string" && typeof value.matchId === "number"
      );
    case "answer":
      return (
        typeof value.playerId === "string" &&
        typeof value.matchId === "number" &&
        typeof value.songId === "number"
      );
    case "query":
      return (
        typeof value.playerId === "string" &&
        typeof value.query_string === "string"
      );
    default:
      return false;
  }
};

const app = express();
const port = 3001;

const server = http.createServer(app);
const wss = new WebSocketServer({ server });

const activeQueue = new Queue<QueueEntry>();
let currentMatch = 0;
const activeMatches: Record<number, MatchState> = {};
const activeSockets = new Map<string, WebSocket>();

const questions = questionsData as Question[];

const sendRandomQuestion = (matchId: number): void => {
  const match = activeMatches[matchId];
  if (!match) {
    return;
  }

  const questionIndex = randomInt(questions.length);
  const question = questions[questionIndex];

  match.answer_chain.push(question);
  match.turn += 1;

  for (const player of match.players) {
    player.socket.send(
      JSON.stringify({
        status: "question",
        question: question.question,
        turn: match.turn,
      }),
    );
  }
};

const handleJoin = (ws: WebSocket, data: JoinMessage): void => {
  const playerId = data.playerId;

  activeSockets.set(playerId, ws);
  if (!activeQueue.isEmpty()) {
    const player1 = activeQueue.dequeue();
    if (!player1) {
      return;
    }

    const player2 = { id: playerId, socket: ws };

    console.log(`matching player ${player1.id} with player ${player2.id}`);

    player1.socket.send(
      JSON.stringify({
        status: "found",
        opponentId: player2.id,
        matchId: currentMatch,
        playerNumber: 0,
      }),
    );

    player2.socket.send(
      JSON.stringify({
        status: "found",
        opponentId: player1.id,
        matchId: currentMatch,
        playerNumber: 1,
      }),
    );

    activeMatches[currentMatch] = {
      players: [
        {
          socket: player1.socket,
          id: player1.id,
          ready: false,
        },
        {
          socket: player2.socket,
          id: player2.id,
          ready: false,
        },
      ],
      turn: 0,
      answer_chain: [],
    };
    currentMatch += 1;
  } else {
    activeQueue.enqueue({
      id: playerId,
      socket: ws,
    });
    ws.send(JSON.stringify({ status: "waiting" }));
  }
};

const handleReady = (data: ReadyMessage): void => {
  const match = activeMatches[data.matchId];
  if (!match) {
    return;
  }

  const playerIndex = match.players[0].id === data.playerId ? 0 : 1;
  const player = match.players[playerIndex];
  player.ready = true;

  for (const value of match.players) {
    if (!value.ready) {
      console.log(`player ${value.id} is not ready`);
      return;
    }
  }

  console.log("all clients ready");
  sendRandomQuestion(data.matchId);
};

const handleQuery = async (data: QueryMessage): Promise<void> => {
  const socket = activeSockets.get(data.playerId);
  if (!socket) {
    console.log(`cannot find socket for player ${data.playerId}`);
    return;
  }

  const hits = await searchGenius(data.query_string);
  console.log(`got ${hits.length} hits searching for "${data.query_string}"`);

  const results = hits.map((hit: GeniusSearchHit) => {
    const artists = hit.result.primary_artists.map((artist) => ({
      name: artist.name,
      id: artist.id,
    }));

    return {
      title: hit.result.title,
      artists,
      release_year: hit.result.release_date_components?.year,
      id: hit.result.id,
    };
  });

  socket.send(
    JSON.stringify({
      status: "query",
      hits: results,
    }),
  );
};

const handleAnswer = async (data: AnswerMessage): Promise<void> => {
  const match = activeMatches[data.matchId];
  if (!match) {
    return;
  }

  if (data.playerId !== match.players[match.turn % 2].id) {
    console.log(`recieved response from wrong player for turn ${match.turn}`);
    return;
  }

  console.log(data);

  const prevSong = match.answer_chain[match.answer_chain.length - 1];
  if (!prevSong) {
    return;
  }

  const guessSong = await getSong(data.songId);
  if (!guessSong) {
    return;
  }

  sendRandomQuestion(data.matchId);
};

app.use(
  cors({
    origin: ["http://localhost:3000"],
    credentials: true,
  }),
);

app.get("/", (_req: Request, res: Response) => {
  res.send("backend service is running");
});

wss.on("connection", (ws, req) => {
  console.log(`WebSocket established at ${req.url}`);

  ws.on("message", (message: RawData) => {
    try {
      const parsedMessage = JSON.parse(message.toString()) as unknown;
      if (!isClientMessage(parsedMessage)) {
        console.log(
          "Error processing message",
          new Error("invalid message shape"),
        );
        return;
      }

      switch (parsedMessage.type) {
        case "join":
          handleJoin(ws, parsedMessage);
          break;
        case "ready":
          handleReady(parsedMessage);
          break;
        case "answer":
          void handleAnswer(parsedMessage);
          break;
        case "query":
          void handleQuery(parsedMessage);
          break;
      }

      console.log(`recieved from client ${parsedMessage.type}`);
    } catch (error) {
      console.log("Error processing message", error);
    }
  });

  ws.on("close", () => {
    console.log("client disconnected");
    activeQueue.remove((player) => player.socket === ws);

    for (const [matchId, game] of Object.entries(activeMatches)) {
      const disconnectedIndex = game.players.findIndex(
        (player) => player.socket === ws,
      );

      if (disconnectedIndex === -1) {
        continue;
      }

      const otherPlayer = game.players[disconnectedIndex === 0 ? 1 : 0];
      if (otherPlayer?.socket?.readyState === WebSocket.OPEN) {
        console.log(`sending error to id: ${otherPlayer.id}`);
        otherPlayer.socket.send(
          JSON.stringify({
            status: "error",
            code: 3,
          }),
        );
      }

      delete activeMatches[Number(matchId)];
      break;
    }
  });
});

server.listen(port, () => {
  console.log(`server listening on port ${port}`);
});
