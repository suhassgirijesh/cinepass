import codePoster from "../assets/CODE 2000 3000.jpg";
import codeBanner from "../assets/CODE banner.jpg";
import code2Img from "../assets/code 2.jpg";
import internationalPoster from "../assets/Untitled-2.jpg";

// Sliding 4:5 Instagram Portrait Character & Promo Posters
import arjunPoster from "../assets/sliding/Arjun english.png";
import compounderPoster from "../assets/sliding/Compounder.jpeg";
import dArjunPoster from "../assets/sliding/D arjun english.png";
import drAdityaPoster from "../assets/sliding/Dr.aditya poster english.png";
import meeraPoster from "../assets/sliding/Meera English.png";
import raanaPoster from "../assets/sliding/RAANA Ps eng.png";
import raviPoster from "../assets/sliding/ravi poster (2).png";
import sarahCharPoster from "../assets/sliding/Sarah Character poster.png";
import sarahStoryPoster from "../assets/sliding/sarah story.png";
import shivaPoster from "../assets/sliding/shiva.jpeg";
import sudhakarPoster from "../assets/sliding/Sudhakar English (1).png";
import uaKannadaPoster from "../assets/sliding/UA KANNADA.png";
import vikramPoster from "../assets/sliding/Vikram english (1).png";
import yashwanthPoster from "../assets/sliding/yashwanth poster (1).png";

// Local Cast & Crew Headshots from src/assets/Actors/
import suhasImg from "../assets/Actors/Suhas.jpeg";
import hruthikImg from "../assets/Actors/Hruthik.jpeg";
import niranjanImg from "../assets/Actors/niranjan.jpeg";
import yukthaaImg from "../assets/Actors/yukthaa.png";
import manyaImg from "../assets/Actors/Manya.png";
import manishImg from "../assets/Actors/manish.PNG";
import raviImg from "../assets/Actors/ravi.jpeg";
import gokulImg from "../assets/Actors/Gokul s .jpg.jpeg";
import pawanImg from "../assets/Actors/pawan.jpeg";
import nithinImg from "../assets/Actors/Nithin.jpeg";
import sagarImg from "../assets/Actors/sagar.jpeg";
import nikkeshImg from "../assets/Actors/nikkesh.jpeg";
import benakeshImg from "../assets/Actors/benakesh.jpeg";
// Note: Rename "WhatsApp Image 2026-12-14 at 2.10....jpeg" to "prajwal.jpeg" in src/assets/Actors/ for a clean import
import prajwalImg from "../assets/Actors/prajwal.jpeg";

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
        name: "Prajwal",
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
    price: 1, // <-- Change back to 150 after testing
    shows: [
      { id: "show-1", time: "02:10 PM", format: "2D • Digital", price: 1 },
      { id: "show-2", time: "03:30 PM", format: "2D • Digital", price: 1 },
    ],
  },
];