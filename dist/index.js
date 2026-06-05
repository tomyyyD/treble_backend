"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const cors_1 = __importDefault(require("cors"));
const crypto_1 = require("crypto");
const express_1 = __importDefault(require("express"));
const http_1 = __importDefault(require("http"));
const ws_1 = __importStar(require("ws"));
const questions_json_1 = __importDefault(require("../questions.json"));
const api_1 = require("./api");
const queue_1 = __importDefault(require("./queue"));
const isObject = (value) => {
    return typeof value === "object" && value !== null;
};
const isClientMessage = (value) => {
    if (!isObject(value) || typeof value.type !== "string") {
        return false;
    }
    switch (value.type) {
        case "join":
            return typeof value.playerId === "string";
        case "ready":
            return (typeof value.playerId === "string" && typeof value.matchId === "number");
        case "answer":
            return (typeof value.playerId === "string" &&
                typeof value.matchId === "number" &&
                typeof value.songId === "number");
        case "query":
            return (typeof value.playerId === "string" &&
                typeof value.query_string === "string");
        default:
            return false;
    }
};
const app = (0, express_1.default)();
const port = 3001;
const server = http_1.default.createServer(app);
const wss = new ws_1.WebSocketServer({ server });
const activeQueue = new queue_1.default();
let currentMatch = 0;
const activeMatches = {};
const activeSockets = new Map();
const questions = questions_json_1.default;
const sendRandomQuestion = (matchId) => {
    const match = activeMatches[matchId];
    if (!match) {
        return;
    }
    const questionIndex = (0, crypto_1.randomInt)(questions.length);
    const question = questions[questionIndex];
    match.answer_chain.push(question);
    match.turn += 1;
    for (const player of match.players) {
        player.socket.send(JSON.stringify({
            status: "question",
            question: question.question,
            turn: match.turn,
        }));
    }
};
const handleJoin = (ws, data) => {
    const playerId = data.playerId;
    activeSockets.set(playerId, ws);
    if (!activeQueue.isEmpty()) {
        const player1 = activeQueue.dequeue();
        if (!player1) {
            return;
        }
        const player2 = { id: playerId, socket: ws };
        console.log(`matching player ${player1.id} with player ${player2.id}`);
        player1.socket.send(JSON.stringify({
            status: "found",
            opponentId: player2.id,
            matchId: currentMatch,
            playerNumber: 0,
        }));
        player2.socket.send(JSON.stringify({
            status: "found",
            opponentId: player1.id,
            matchId: currentMatch,
            playerNumber: 1,
        }));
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
    }
    else {
        activeQueue.enqueue({
            id: playerId,
            socket: ws,
        });
        ws.send(JSON.stringify({ status: "waiting" }));
    }
};
const handleReady = (data) => {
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
const handleQuery = async (data) => {
    const socket = activeSockets.get(data.playerId);
    if (!socket) {
        console.log(`cannot find socket for player ${data.playerId}`);
        return;
    }
    const hits = await (0, api_1.searchGenius)(data.query_string);
    console.log(`got ${hits.length} hits searching for "${data.query_string}"`);
    const results = hits.map((hit) => {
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
    socket.send(JSON.stringify({
        status: "query",
        hits: results,
    }));
};
const handleAnswer = async (data) => {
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
    const guessSong = await (0, api_1.getSong)(data.songId);
    if (!guessSong) {
        return;
    }
    sendRandomQuestion(data.matchId);
};
app.use((0, cors_1.default)({
    origin: ["http://localhost:3000"],
    credentials: true,
}));
app.get("/", (_req, res) => {
    res.send("backend service is running");
});
wss.on("connection", (ws, req) => {
    console.log(`WebSocket established at ${req.url}`);
    ws.on("message", (message) => {
        try {
            const parsedMessage = JSON.parse(message.toString());
            if (!isClientMessage(parsedMessage)) {
                console.log("Error processing message", new Error("invalid message shape"));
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
        }
        catch (error) {
            console.log("Error processing message", error);
        }
    });
    ws.on("close", () => {
        console.log("client disconnected");
        activeQueue.remove((player) => player.socket === ws);
        for (const [matchId, game] of Object.entries(activeMatches)) {
            const disconnectedIndex = game.players.findIndex((player) => player.socket === ws);
            if (disconnectedIndex === -1) {
                continue;
            }
            const otherPlayer = game.players[disconnectedIndex === 0 ? 1 : 0];
            if (otherPlayer?.socket?.readyState === ws_1.default.OPEN) {
                console.log(`sending error to id: ${otherPlayer.id}`);
                otherPlayer.socket.send(JSON.stringify({
                    status: "error",
                    code: 3,
                }));
            }
            delete activeMatches[Number(matchId)];
            break;
        }
    });
});
server.listen(port, () => {
    console.log(`server listening on port ${port}`);
});
