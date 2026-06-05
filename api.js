const { loadEnvFile } = require("node:process");
loadEnvFile("./secrets.env");

const query_url = "https://api.genius.com/search";

const SearchGenius = async (song_title) => {
  const geniusUrl = new URL(query_url);
  geniusUrl.searchParams.set("q", song_title);

  try {
    const response = await fetch(geniusUrl, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${process.env.CLIENT_ACCESS_TOKEN}`,
      },
    });
    if (!response.ok) {
      console.error("Genius failed to respond");
    }
    const response_data = await response.json();

    // response_data.response.hits.forEach((hit) => {
    //   console.log(hit);
    // });
    return response_data.response.hits;
  } catch (error) {
    console.error(`Request to Genius failed`);
    return null;
  }
};

const GetSong = async (song_id) => {
  try {
    const response = await fetch(`${query_url}/song_id`, {
      headers: {
        Authorization: `Bearer ${process.env.CLIENT_ACCESS_TOKEN}`,
      },
    });
    const response_data = await response.json();
    return response_data.response.song;
  } catch (error) {
    console.error(`Genius API request failed`);
    return null;
  }
};

module.exports = {
  searchGenius: SearchGenius,
  getSong: GetSong,
};
