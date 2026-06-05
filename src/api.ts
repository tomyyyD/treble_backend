import { loadEnvFile } from "node:process";

loadEnvFile("./secrets.env");

const queryUrl = "https://api.genius.com/search";
const songUrl = "https://api.genius.com/songs";

export interface GeniusArtist {
  id: number;
  name: string;
}

export interface GeniusSong {
  id: number;
  title: string;
  primary_artist: GeniusArtist;
  release_date_components?: {
    year?: number;
    month?: number;
    day?: number;
  };
}

export interface GeniusSearchHit {
  result: {
    id: number;
    title: string;
    primary_artists: GeniusArtist[];
    release_date_components?: {
      year?: number;
      month?: number;
      day?: number;
    };
  };
}

interface GeniusSearchResponse {
  response: {
    hits: GeniusSearchHit[];
  };
}

interface GeniusSongResponse {
  response: {
    song: GeniusSong;
  };
}

export const searchGenius = async (
  songTitle: string,
): Promise<GeniusSearchHit[]> => {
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

    const responseData = (await response.json()) as GeniusSearchResponse;
    return responseData.response?.hits ?? [];
  } catch (error) {
    console.error("Request to Genius failed", error);
    return [];
  }
};

export const getSong = async (songId: number): Promise<GeniusSong | null> => {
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

    const responseData = (await response.json()) as GeniusSongResponse;
    return responseData.response?.song ?? null;
  } catch (error) {
    console.error("Genius API request failed", error);
    return null;
  }
};
