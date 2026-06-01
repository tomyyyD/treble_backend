const express = require("express");
const cors = require("cors");
const http = require("http");
const WebSocket = require("ws");
const Queue = require("./queue.js");
const data = require("./questions.json");
const { randomInt } = require("crypto");

const app = express();
const port = 3001;

const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

const activequeue = new Queue();
let current_match = 0;
const activeMatches = {};
const activeSockets = new Map();

const questions = data;

const SendRandomQuestion = (matchId) => {
  const question_index = randomInt(questions.length);
  const question = questions[question_index];

  // update active matches data structure
  activeMatches[matchId].answer_chain.push(question);
  activeMatches[matchId].turn += 1;

  for (const [key, value] of Object.entries(
    activeMatches[matchId]["players"],
  )) {
    value.socket.send(
      JSON.stringify({
        status: "question",
        question: question.question,
        turn: activeMatches[matchId].turn,
      }),
    );
  }
};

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
        playerNumber: 0,
      }),
    );

    player2.socket.send(
      JSON.stringify({
        status: "found",
        opponentId: player1.id,
        matchId: current_match,
        playerNumber: 1,
      }),
    );
    activeMatches[current_match] = {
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

  const player_index =
    activeMatches[matchId]["players"][0].id === playerId ? 0 : 1;

  console.log(player_index);
  console.log(
    `readyID ${playerId}, match[0]ID ${activeMatches[matchId]["players"][0].id}`,
  );
  const player = activeMatches[matchId]["players"][player_index];

  player.ready = true;

  // check if all players are ready
  for (const [key, value] of Object.entries(
    activeMatches[matchId]["players"],
  )) {
    if (!value.ready) {
      console.log(`player ${value} is not ready`);
      return;
    }
  }
  console.log(`all clients ready`);
  // all players are ready, send question
  // const question_index = randomInt(questions.length);
  // const question = questions[question_index];
  // for (const [key, value] of Object.entries(
  //   activeMatches[matchId]["players"],
  // )) {
  //   value.socket.send(
  //     JSON.stringify({
  //       status: "question",
  //       question: question.question,
  //       options: question.options,
  //     }),
  //   );
  // }
  SendRandomQuestion(matchId);

  // player.ready = false;
  // const opponent_index = player_index === 0 ? 1 : 0;
  // activeMatches[matchId]["players"][opponent_index].ready = false;

  // activeMatches[matchId]["questions"].push(question);
};

const HandleAnswer = (data) => {
  const playerId = data.playerId;
  const matchId = data.matchId;
  const option_index = data.option_index;

  const match = activeMatches[matchId];

  if (playerId !== match.players[match.turn % 2].id) {
    console.log(`recieved response from wrong player for turn ${match.turn}`);
    return;
  }

  // const opponent_index = player_index === 0 ? 1 : 0;
  // const players = match["players"];
  // players[player_index].ready = true;
  // match.current_answers[player_index] = option_index;

  // if (players[opponent_index].ready == true) {
  //   // both players have answered and the question is complete
  //   // check the responses of the questions
  //   const correct_answer =
  //     match.questions[match.questions.length - 1].answer_index;
  //   if (match.current_answers[player_index] === correct_answer) {
  //     players[player_index].score += 1;
  //   }
  //   if (match.current_answers[opponent_index] === correct_answer) {
  //     players[opponent_index].score += 1;
  //   }
  //   // reset the ready flags
  //   players[player_index].ready = false;
  //   players[opponent_index].ready = false;

  //   // send a new question
  //   SendRandomQuestion(matchId);
  // } else {
  //   // other player has not answered
  //   // send to opponent that an answer has occured
  //   players[opponent_index].socket.send(
  //     JSON.stringify({ status: "opponent_answer" }),
  //   );
  // }

  console.log(data);
  // look at current last elem in the answer_chain
  // see if current answer matches in producer, artist, release year

  // for now just send same thing to both players
  // players[opponent_index].socket.send(JSON.stringify({}));
  SendRandomQuestion(matchId);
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
        case "answer":
          HandleAnswer(data);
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

    for (const [matchId, game] of Object.entries(activeMatches)) {
      const disconnectedIndex = game["players"].findIndex(
        (player) => player.socket === ws,
      );

      if (disconnectedIndex === -1) {
        continue;
      }

      const otherPlayer = game["players"][disconnectedIndex === 0 ? 1 : 0];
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
