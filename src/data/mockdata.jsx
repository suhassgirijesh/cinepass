import codePoster from "../assets/optimized/CODE 2000 3000.webp";
import codeBanner from "../assets/optimized/CODE banner.webp";
import code2Img from "../assets/optimized/code 2.webp";
import internationalPoster from "../assets/optimized/Untitled-2.webp";

// Character and promo poster gallery
import arjunPoster from "../assets/optimized/sliding/Arjun english.webp";
import compounderPoster from "../assets/optimized/sliding/Compounder.webp";
import dArjunPoster from "../assets/optimized/sliding/D arjun english.webp";
import drAdityaPoster from "../assets/optimized/sliding/Dr.aditya poster english.webp";
import meeraPoster from "../assets/optimized/sliding/Meera English.webp";
import raanaPoster from "../assets/optimized/sliding/RAANA Ps eng.webp";
import raviPoster from "../assets/optimized/sliding/ravi poster (2).webp";
import sarahCharPoster from "../assets/optimized/sliding/Sarah Character poster.webp";
import sarahStoryPoster from "../assets/optimized/sliding/sarah story.webp";
import shivaPoster from "../assets/optimized/sliding/shiva.webp";
import sudhakarPoster from "../assets/optimized/sliding/Sudhakar English (1).webp";
import uaKannadaPoster from "../assets/optimized/sliding/UA KANNADA.webp";
import vikramPoster from "../assets/optimized/sliding/Vikram english (1).webp";
import yashwanthPoster from "../assets/optimized/sliding/yashwanth poster (1).webp";

// Local Cast & Crew Headshots from src/assets/Actors/
import suhasImg from "../assets/optimized/Actors/Suhas.webp";
import hruthikImg from "../assets/optimized/Actors/Hruthik.webp";
import niranjanImg from "../assets/optimized/Actors/niranjan.webp";
import yukthaaImg from "../assets/optimized/Actors/yukthaa.webp";
import manyaImg from "../assets/optimized/Actors/Manya.webp";
import manishImg from "../assets/optimized/Actors/manish.webp";
import raviImg from "../assets/optimized/Actors/ravi.webp";
import gokulImg from "../assets/optimized/Actors/Gokul s .jpg.webp";
import pawanImg from "../assets/optimized/Actors/pawan.webp";
import nithinImg from "../assets/optimized/Actors/Nithin.webp";
import sagarImg from "../assets/optimized/Actors/sagar.webp";
import nikkeshImg from "../assets/optimized/Actors/nikkesh.webp";
import benakeshImg from "../assets/optimized/Actors/benakesh.webp";
// Note: Rename "WhatsApp Image 2026-12-14 at 2.10....jpeg" to "prajwal.jpeg" in src/assets/Actors/ for a clean import
import prajwalImg from "../assets/optimized/Actors/prajwal.webp";

export const CITIES = ["Bengaluru"];

export const MOVIES = [
  {
    id: "0",
    title: "C.O.D.E",
    genre: ["Suspense", "Thriller"],
    language: "Kannada",
    duration: "50 mins",
    rating: "9.8/10",
    votes: "150.0K",
    releaseDate: "26 Dec 2026",
    certificate: "U/A",
    poster: codePoster,
    banner: codeBanner,
    nowShowingPoster: code2Img,
    internationalPoster: internationalPoster,
    trailerUrl: "https://www.youtube.com/embed/OBk6c1FMH-I?si=IYge7yt6yO2hmHbj",
    gallery: [
      arjunPoster,
      compounderPoster,
      dArjunPoster,
      drAdityaPoster,
      meeraPoster,
      raanaPoster,
      raviPoster,
      sarahCharPoster,
      sarahStoryPoster,
      shivaPoster,
      sudhakarPoster,
      uaKannadaPoster,
      vikramPoster,
      yashwanthPoster,
    ],
    synopsis:
      "A gripping 50-minute suspense thriller where every clue unlocks a deeper conspiracy and every second counts.",
    cast: [
      {
        name: "Suhas Girijesh",
        role: "Actor",
        image: suhasImg,
      },
      {
        name: "Hruthik Gowda",
        role: "Actor",
        image: hruthikImg,
      },
      {
        name: "Sai Niranjan",
        role: "Actor",
        image: niranjanImg,
      },
      {
        name: "Yukthaa Yasya",
        role: "Actor",
        image: yukthaaImg,
      },
      {
        name: "Manya Gowda",
        role: "Actor",
        image: manyaImg,
      },
      {
        name: "Manish M",
        role: "Actor",
        image: manishImg,
      },
      {
        name: "Ravi Kiran",
        role: "Actor",
        image: raviImg,
      },
      {
        name: "Gokul Srinivas",
        role: "Actor",
        image: gokulImg,
      },
      {
        name: "Pawan",
        role: "Actor",
        image: pawanImg,
      },
      {
        name: "Nithin K M",
        role: "Actor",
        image: nithinImg,
      },
    ],
    crew: [
      {
        name: "Hruthik Gowda",
        role: "Director",
        image: hruthikImg,
      },
      {
        name: "Prajwal K R",
        role: "DOP",
        image: prajwalImg,
      },
      {
        name: "Sagar",
        role: "Editor",
        image: sagarImg,
      },
      {
        name: "Nikkessh",
        role: "Music",
        image: nikkeshImg,
      },
      {
        name: "Benakesh",
        role: "DOP",
        image: benakeshImg,
      },
    ],
  },
];

export const SHOW_DATES = [
  { id: "2026-12-26", label: "Sat, 26 Dec", fullDate: "26 Dec 2026" },
];

export const THEATERS = [
  {
    id: "t1",
    name: "SRV Theatre, Malleshwaram",
    city: "Bengaluru",
    location: "Malleshwaram, Bengaluru",
    mapEmbedUrl:
      "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3887.4689666323547!2d77.56552147507685!3d13.005780487312752!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3bae162c0410320f%3A0xf49e38949c6f28c1!2sSRV%20preview%20Theatre!5e0!3m2!1sen!2sin!4v1797192022235!5m2!1sen!2sin",
    mapLink:
      "https://www.google.com/maps/search/?api=1&query=SRV+Preview+Theatre+Malleshwaram+Bengaluru",
    timings: ["02:10 PM", "03:30 PM"],
    price: 150,
    shows: [
      { id: "show-1", time: "02:10 PM", format: "2D • Digital", price: 150 },
      { id: "show-2", time: "03:30 PM", format: "2D • Digital", price: 150 },
    ],
  },
];

