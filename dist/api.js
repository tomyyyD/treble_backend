"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getSong = exports.searchGenius = void 0;
const node_process_1 = require("node:process");
(0, node_process_1.loadEnvFile)("./secrets.env");
const queryUrl = "https://api.genius.com/search";
const songUrl = "https://api.genius.com/songs";
const searchGenius = async (songTitle) => {
    const geniusUrl = new URL(queryUrl);
    geniusUrl.searchParams.set("q", songTitle);
    try {
        const response = await fetch(geniusUrl, {
            method: "GET",
            headers: {
                Authorization: `Bearer ${process.env.CLIENT_ACCESS_TOKEN}`,
            },
        });
        if (!response.ok) {
            console.error("Genius failed to respond");
            return [];
        }
        const responseData = (await response.json());
        return responseData.response?.hits ?? [];
    }
    catch (error) {
        console.error("Request to Genius failed", error);
        return [];
    }
};
exports.searchGenius = searchGenius;
const getSong = async (songId) => {
    try {
        const response = await fetch(`${songUrl}/${songId}`, {
            headers: {
                Authorization: `Bearer ${process.env.CLIENT_ACCESS_TOKEN}`,
            },
        });
        if (!response.ok) {
            console.error("Genius failed to respond");
            return null;
        }
        const responseData = (await response.json());
        return responseData.response?.song ?? null;
    }
    catch (error) {
        console.error("Genius API request failed", error);
        return null;
    }
};
exports.getSong = getSong;
