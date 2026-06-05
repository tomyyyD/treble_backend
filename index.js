const express = require("express");
const cors = require("cors");
const http = require("http");
const WebSocket = require("ws");
const Queue = require("./queue.js");
const data = require("./questions.json");
const { randomInt } = require("crypto");
const { searchGenius, getSong } = require("./api.js");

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

const HandleQuery = async (data) => {
  const player_id = data.playerId;
  const query_string = data.query_string;
  const socket = activeSockets.get(player_id);
  if (socket == undefined) {
    console.log(`cannot find socket for player ${player_id}`);
    return;
  }

  // console.log(`searching for ${query_string}`);
  const hits = await searchGenius(query_string);
  console.log(`got ${hits.length} hits searching for "${query_string}"`);

  // get rid of unneccessary info
  const results = hits.map((hit, idx) => {
    const artists = hit.result.primary_artists.map((artist, idx) => {
      return {
        name: artist.name,
        id: artist.id,
      };
    });
    return {
      title: hit.result.title,
      artists: artists,
      release_year: hit.result.release_date_components?.year,
      id: hit.result.id,
    };
  });

  const msg = {
    status: "query",
    hits: results,
  };

  console.log("sending response");
  socket.send(JSON.stringify(msg));
};

const HandleAnswer = async (data) => {
  const player_id = data.playerId;
  const match_id = data.matchId;
  const song_id = data.songId;

  const match = activeMatches[match_id];

  if (player_id !== match.players[match.turn % 2].id) {
    console.log(`recieved response from wrong player for turn ${match.turn}`);
    return;
  }

  console.log(data);

  // get data on the prev song in the chain
  const prev_song = match.answer_chain[match.answer_chain.length - 1];
  if (song_id === prev_song.id) {
    // return some sort of invalid response here
    return;
  }

  // get data for the answered song
  const guess_song = getSong(song_id);

  if (
    guess_song.artist.id !== prev_song.artist.id ||
    guess_song.release_year !== prev_song.release_year
  ) {
    // no valid connections
    return;
  } else if (
    guess_song.artist.id === prev_song.artist.id &&
    guess_song.release_year === prev_song.release_year
  ) {
    // both are connections, mark both
  } else if (guess_song.artist.id === prev_song.artist.id) {
    // only artist is connection
  } else if (guess_song.release_year === prev_song.release_year) {
    // only release year is connection
  }

  // valid connection

  // for now just send same thing to both players
  // players[opponent_index].socket.send(JSON.stringify({}));
  SendRandomQuestion(match_id);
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
        case "query":
          HandleQuery(data);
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
