const express = require("express");
const cors = require("cors");
const http = require("http");
const WebSocket = require("ws");
const Queue = require("./queue.js");

const app = express();
const port = 3001;

const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

const activequeue = new Queue();
let current_match = 0;
const activeMatches = {};
const activeSockets = new Map();

const HandleJoin = (ws, data) => {
  const playerId = data.playerId;

  activeSockets.set(playerId, ws);
  if (!activequeue.isEmpty()) {
    // if someone is in the queue, pop and create match
    const player1 = activequeue.dequeue();
    const player2 = { id: playerId, socket: ws };

    console.log(`matching player ${player1.id} with player ${player2.id}`);

    player1.socket.send(
      JSON.stringify({
        status: "found",
        opponentId: player2.id,
        matchId: current_match,
      }),
    );

    player2.socket.send(
      JSON.stringify({
        status: "found",
        opponentId: player1.id,
        matchId: current_match,
      }),
    );
    activeMatches[current_match] = [
      {
        socket: player1.socket,
        id: player1.id,
        ready: false,
        score: 0,
      },
      {
        socket: player2.socket,
        id: player2.id,
        ready: false,
        score: 0,
      },
    ];
    current_match++;
  } else {
    // add to activeQueue
    activequeue.enqueue({
      id: playerId,
      socket: ws,
    });
    ws.send(JSON.stringify({ status: "waiting" }));
  }
};

const HandleReady = (data) => {
  const matchId = data.matchId;
  const playerId = data.playerId;
  // console.log(data.playerId);
  // console.log(activeMatches[matchId][0].id);
  // console.log(activeMatches[matchId][1].id);
  const player_index = activeMatches[matchId][0].id === playerId ? 0 : 1;

  console.log(player_index);
  console.log(
    `readyID ${playerId}, match[0]ID ${activeMatches[matchId][0].id}`,
  );
  const player = activeMatches[matchId][player_index];
  // console.log(`${player.playerId} ready flag is ${player.ready}`);
  player.ready = true;

  // check if all players are ready
  for (const [key, value] of Object.entries(activeMatches[matchId])) {
    if (!value.ready) {
      return;
    }
  }
  // all players are ready, send question
  for (const [key, value] of Object.entries(activeMatches[matchId])) {
    value.socket.send(
      JSON.stringify({ status: "question", question: "how many things?" }),
    );
  }
};

app.use(
  cors({
    origin: ["http://localhost:3000"],
    credentials: true,
  }),
);

app.get("/", (req, res) => {
  res.send("backend service is running");
});

wss.on("connection", (ws, req) => {
  console.log(`WebSocket established at ${req.url}`);
  // ws.send("hello from server");

  ws.on("message", (message) => {
    try {
      const data = JSON.parse(message.toString());
      switch (data.type) {
        case "join":
          HandleJoin(ws, data);
          break;
        case "ready":
          HandleReady(data);
          break;
      }
      console.log(`recieved from client ${data.type}`);
    } catch (err) {
      console.log("Error processing message", err);
    }
  });

  ws.on("close", () => {
    console.log("client disconnected");
    activequeue.remove((player) => player.socket === ws);

    for (const [matchId, players] of Object.entries(activeMatches)) {
      const disconnectedIndex = players.findIndex(
        (player) => player.socket === ws,
      );

      if (disconnectedIndex === -1) {
        continue;
      }

      const otherPlayer = players[disconnectedIndex === 0 ? 1 : 0];
      if (otherPlayer?.socket?.readyState === WebSocket.OPEN) {
        console.log(`sending error to id: ${otherPlayer.id}`);
        otherPlayer.socket.send(
          JSON.stringify({
            status: "error",
            code: 3,
          }),
        );
      }

      delete activeMatches[matchId];
      break;
    }
  });
});

server.listen(port, () => {
  console.log(`server listening on port ${port}`);
});
