import type { ImageProps } from "expo-image";

type MovieAssetSource = NonNullable<ImageProps["source"]>;

export interface PersonCredit {
  name: string;
  role: string;
  image: MovieAssetSource;
}

export interface MovieEditorial {
  title: string;
  genre: string[];
  language: string;
  duration: string;
  certificate: string;
  poster: MovieAssetSource;
  banner: MovieAssetSource;
  trailerUrl: string;
  gallery: MovieAssetSource[];
  synopsis: string;
  cast: PersonCredit[];
  crew: PersonCredit[];
}

export const STRIEVE_GRID_LOGO: MovieAssetSource = require("../../assets/movie/strieve-grid-logo.webp");

export const MOVIE_EDITORIAL: MovieEditorial = {
  title: "C.O.D.E",
  genre: ["Suspense", "Thriller"],
  language: "Kannada",
  duration: "50 mins",
  certificate: "U/A",
  poster: require("../../assets/movie/code-poster.webp"),
  banner: require("../../assets/movie/code-banner.webp"),
  trailerUrl: "https://www.youtube.com/watch?v=OBk6c1FMH-I",
  gallery: [
    require("../../assets/movie/gallery/arjun.webp"),
    require("../../assets/movie/gallery/compounder.webp"),
    require("../../assets/movie/gallery/d-arjun.webp"),
    require("../../assets/movie/gallery/dr-aditya.webp"),
    require("../../assets/movie/gallery/meera.webp"),
    require("../../assets/movie/gallery/raana.webp"),
    require("../../assets/movie/gallery/ravi.webp"),
    require("../../assets/movie/gallery/sarah-char.webp"),
    require("../../assets/movie/gallery/sarah-story.webp"),
    require("../../assets/movie/gallery/shiva.webp"),
    require("../../assets/movie/gallery/sudhakar.webp"),
    require("../../assets/movie/gallery/ua-kannada.webp"),
    require("../../assets/movie/gallery/vikram.webp"),
    require("../../assets/movie/gallery/yashwanth.webp"),
  ],
  synopsis:
    "A gripping 50-minute suspense thriller where every clue unlocks a deeper conspiracy and every second counts.",
  cast: [
    { name: "Suhas Girijesh", role: "Actor", image: require("../../assets/movie/actors/suhas.webp") },
    { name: "Hruthik Gowda", role: "Actor", image: require("../../assets/movie/actors/hruthik.webp") },
    { name: "Sai Niranjan", role: "Actor", image: require("../../assets/movie/actors/niranjan.webp") },
    { name: "Yukthaa Yasya", role: "Actor", image: require("../../assets/movie/actors/yukthaa.webp") },
    { name: "Manya Gowda", role: "Actor", image: require("../../assets/movie/actors/manya.webp") },
    { name: "Manish M", role: "Actor", image: require("../../assets/movie/actors/manish.webp") },
    { name: "Ravi Kiran", role: "Actor", image: require("../../assets/movie/actors/ravi.webp") },
    { name: "Gokul Srinivas", role: "Actor", image: require("../../assets/movie/actors/gokul.webp") },
    { name: "Pawan", role: "Actor", image: require("../../assets/movie/actors/pawan.webp") },
    { name: "Nithin K M", role: "Actor", image: require("../../assets/movie/actors/nithin.webp") },
  ],
  crew: [
    { name: "Hruthik Gowda", role: "Director", image: require("../../assets/movie/actors/hruthik.webp") },
    { name: "Prajwal K R", role: "DOP", image: require("../../assets/movie/actors/prajwal.webp") },
    { name: "Sagar", role: "Editor", image: require("../../assets/movie/actors/sagar.webp") },
    { name: "Nikkessh", role: "Music", image: require("../../assets/movie/actors/nikkesh.webp") },
    { name: "Benakesh", role: "DOP", image: require("../../assets/movie/actors/benakesh.webp") },
  ],
};

export function getMovieEditorial(title: string): Partial<MovieEditorial> {
  return title === MOVIE_EDITORIAL.title ? MOVIE_EDITORIAL : {};
}
