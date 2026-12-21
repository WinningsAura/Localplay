import type { Program } from "../components/ProgramComparison";

const registrationUrl = "https://newmarket.perfectmind.com/Clients/BookMe4?widgetId=15f6af07-39c5-473e-b053-96653f77a406";
const schedulesUrl = "https://www.newmarket.ca/schedules";
const checked = "Sep 26, 2026";
const coordinates = { province: "Ontario", municipality: "Newmarket", latitude: 44.0592, longitude: -79.4613 };
const styles: Record<string, [string, string]> = {
  Swimming: ["🏊", "#dff5f1"], Skating: ["⛸️", "#e6edff"], Fitness: ["💪", "#fff2c9"],
  "Racquet sports": ["🏸", "#e8f3d9"], Camps: ["🏕️", "#e8f3d9"], Recreation: ["🎯", "#e6edff"],
};

function program(title: string, activity: string, place: string, age: string, price: string, url = registrationUrl, time = "Current sessions vary — see official schedule"): Program {
  const [emoji, accent] = styles[activity] || styles.Recreation;
  return { tag: `${activity.toUpperCase()} · CHECK AVAILABILITY`, title, org: "Town of Newmarket", place, time, age, price, accent, emoji, url, checked, activity, phone: "905-895-5193", ...coordinates };
}

export const newmarketPrograms: Program[] = [
  program("Adult Recreation Programs", "Recreation", "Newmarket recreation facilities", "Adults 18+", "See current fee"),
  program("Adults 55+ Programs", "Recreation", "Newmarket Seniors' Meeting Place", "Adults 55+", "See current fee"),
  program("Children's Programs", "Recreation", "Newmarket recreation facilities", "Children", "See current fee"),
  program("Preschool Programs", "Recreation", "Newmarket recreation facilities", "Preschool", "See current fee"),
  program("Youth Programs", "Recreation", "Recreation Youth Centre", "Ages 10–20", "See current fee"),
  program("Inclusion and Adapted Programs", "Recreation", "Newmarket recreation facilities", "Multiple ages", "See current fee"),
  program("PA Day, Winter and March Break Camps", "Camps", "Newmarket camp locations", "Ages 4–19", "See current fee"),
  program("Group Fitness Classes", "Fitness", "Magna Centre / Ray Twinney Recreation Complex", "Multiple ages", "$10.25 single visit", schedulesUrl),
  program("Yoga Drop-In", "Fitness", "Ray Twinney Recreation Complex", "Multiple ages", "$10.25 single visit", schedulesUrl),
  program("Zumba Drop-In", "Fitness", "Ray Twinney Recreation Complex", "Multiple ages", "$10.25 single visit", schedulesUrl),
  program("Pilates Drop-In", "Fitness", "Magna Centre", "Multiple ages", "$10.25 single visit", schedulesUrl),
  program("Pickleball Drop-In", "Racquet sports", "Magna Centre", "Multiple ages", "$3.75 single visit", schedulesUrl),
  program("Badminton Drop-In", "Racquet sports", "Magna Centre", "Multiple ages", "$3.75 single visit", schedulesUrl),
  program("Tennis Programs", "Racquet sports", "Newmarket tennis facilities", "Multiple ages", "See current fee"),
  program("Public Skating", "Skating", "Magna Centre / Ray Twinney Recreation Complex", "All ages", "$2.25–$3.75", schedulesUrl),
  program("Shinny", "Skating", "Newmarket arenas", "Multiple ages", "$6.25", schedulesUrl),
  program("Skating Programs", "Skating", "Newmarket arenas", "Multiple ages", "See current fee"),
  program("Lane and Public Swim", "Swimming", "Magna Centre / Ray Twinney Recreation Complex", "All ages", "$2.25–$3.75", schedulesUrl),
  program("Aqua Fitness", "Swimming", "Newmarket aquatic facilities", "Multiple ages", "$7.75", schedulesUrl),
  program("Swimming Lessons", "Swimming", "Newmarket aquatic facilities", "Multiple ages", "See current fee"),
  program("Recreation Youth Centre Gymnasium", "Recreation", "Recreation Youth Centre", "Youth", "$1.50", schedulesUrl),
  program("Indoor Skate Park Drop-In", "Recreation", "Recreation Youth Centre & Indoor Skate Park", "All ages", "$5.50", schedulesUrl),
];
