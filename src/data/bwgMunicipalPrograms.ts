import type { Program } from "../components/ProgramComparison";

const municipality = "Bradford West Gwillimbury";
const org = "Town of Bradford West Gwillimbury";
const checked = "Sep 24, 2026";
const base = { org, province: "Ontario", municipality, latitude: 44.1168, longitude: -79.6163, checked };
const leisureUrl = "https://www.townofbwg.com/recreation-culture/bwg-leisure-centre/";
const swimmingUrl = "https://www.townofbwg.com/recreation-culture/bwg-leisure-centre/swimming/";
const lessonsUrl = "https://www.townofbwg.com/recreation-culture/bwg-leisure-centre/swimming/swimming-lessons/";
const membershipsUrl = "https://www.townofbwg.com/recreation-culture/bwg-leisure-centre/memberships/";
const campsUrl = "https://www.townofbwg.com/recreation-culture/bwg-leisure-centre/recreation-programs-and-camps/camps/";

function program(item: Partial<Program> & Pick<Program, "title" | "activity" | "place" | "time" | "age" | "price" | "url">): Program {
  const styles: Record<string, [string, string]> = { Swimming: ["🏊", "#dff5f1"], Fitness: ["💪", "#fff2c9"], Skating: ["⛸️", "#e6edff"], Recreation: ["🎯", "#eee9ff"], Camps: ["🏕️", "#e8f3d9"] };
  const [emoji, accent] = styles[item.activity] ?? styles.Recreation;
  return { ...base, tag: `${item.activity.toUpperCase()} · MUNICIPAL`, emoji, accent, ...item } as Program;
}

const dropIns = [
  program({ title: "Leisure Swim", activity: "Swimming", place: "Bradford Lions Aquatic Centre", time: "See live drop-in calendar", age: "All ages", price: "From free–$5.50", url: swimmingUrl }),
  program({ title: "Parent & Tot Swim", activity: "Swimming", place: "Bradford Lions Aquatic Centre", time: "See live drop-in calendar", age: "Caregivers with children 6 and under", price: "From free–$5.50", url: swimmingUrl }),
  program({ title: "Lane Swim", activity: "Swimming", place: "Bradford Lions Aquatic Centre", time: "See live drop-in calendar", age: "13+", price: "From $4.75", url: swimmingUrl }),
  program({ title: "Relax Swim", activity: "Swimming", place: "Bradford Lions Aquatic Centre", time: "See live drop-in calendar", age: "All ages", price: "From free–$5.50", url: swimmingUrl }),
  program({ title: "Gymnasium Drop-In", activity: "Recreation", place: "BWG Leisure Centre", time: "See live drop-in calendar", age: "All ages", price: "From $3.75", url: membershipsUrl }),
  program({ title: "Leisure Skating Drop-In", activity: "Skating", place: "BWG Leisure Centre", time: "See live drop-in calendar", age: "All ages", price: "From free–$4.75", url: membershipsUrl }),
  program({ title: "Fitness Centre and Group Fitness", activity: "Fitness", place: "BWG Leisure Centre", time: "Mon–Fri 6am–10pm · weekends 7:30am–5pm", age: "13+", price: "From $10 drop-in", url: membershipsUrl }),
  program({ title: "Youth Recreation Centre", activity: "Recreation", place: "226 Colborne Street, Bradford", time: "Tue–Fri 4pm–8pm · returning Sep 14, 2026", age: "Grades 7–12 · maximum age 18", price: "$1 drop-in · $20 annual", url: "https://www.townofbwg.com/recreation-culture/bwg-leisure-centre/recreation-programs-and-camps/youth/" }),
  program({ title: "Youth Lounge", activity: "Recreation", place: "BWG Leisure Centre", time: "Mon–Fri 4pm–8pm · exclusions apply", age: "Grades 7–12 · maximum age 18", price: "See official page", url: "https://www.townofbwg.com/recreation-culture/bwg-leisure-centre/recreation-programs-and-camps/youth/" }),
];

const lessonGroups = [
  ["Parent & Tot Swim Lessons", "4–36 months", "From $59.28", "Parent & Tot 1–3"],
  ["Preschool Swim Lessons", "3–6 years", "From $59.28", "Preschool 1–5"],
  ["School Age Swim Lessons", "5–12 years", "From $59.28", "Swimmer 1–6"],
  ["Advanced Swim Lessons", "8–14 years", "From $59.28", "Rookie, Ranger and Star Patrol · Fitness Swimmer · Bronze Star"],
  ["Swim Sports", "8–14 years", "From $59.28", "Lifesaving Sport Fundamentals"],
  ["Teen Swim Lessons", "12–17 years", "From $59.28", "Teen 1–3"],
  ["Adult Swim Lessons", "18+", "From $59.28", "Adult 1–3"],
].map(([title, age, price, levels]) => program({ title, activity: "Swimming", place: "Bradford Lions Aquatic Centre", time: `${levels} · Summer sessions vary`, age, price, url: lessonsUrl }));

const campRows = [
  ["Fun in the Sun", "4–5 years", "Lions Park", "$215 / 5 days · $172 / 4 days"],
  ["Camp Splash & Dash", "5–6 years", "Lions Park", "$215 / 5 days · $172 / 4 days"],
  ["Tiny Trekkers", "6–8 years", "Lions Park", "$215 / 5 days · $172 / 4 days"],
  ["Youth Adventure Camp", "10–13 years", "Youth Recreation Centre", "$240 / 5 days · $192 / 4 days"],
  ["Camp Cyclone", "6–8 years", "Bradford & District Memorial Community Centre", "$215 / 5 days · $172 / 4 days"],
  ["Camp Whirlwind", "7–9 years", "Bradford & District Memorial Community Centre", "$215 / 5 days · $172 / 4 days"],
  ["Camp Whatta Trip!", "10–13 years", "Bradford & District Memorial Community Centre", "$285 / 5 days · $228 / 4 days"],
  ["Curious Campers", "4–5 years", "BWG Leisure Centre", "$215 / 5 days · $172 / 4 days"],
  ["Lil' Champions", "6–8 years", "BWG Leisure Centre", "$225 / 5 days · $180 / 4 days"],
  ["Young Champions", "9–11 years", "BWG Leisure Centre", "$225 / 5 days · $180 / 4 days"],
  ["Camp Xtreme", "6–8 years", "Henderson Memorial Park", "$215 / 5 days · $172 / 4 days"],
  ["All Terrain Adventures", "9–11 years", "Henderson Memorial Park", "$215 / 5 days · $172 / 4 days"],
  ["Camp Far Out!", "6–8 years", "Bond Head Hall", "$215 / 5 days · $172 / 4 days"],
  ["Camp Chameleon", "9–13 years", "Bond Head Hall", "$240 / 5 days · $192 / 4 days"],
  ["Aqua Adventures", "7–9 years", "BWG Leisure Centre", "$450 / 10 days · $405 / 9 days"],
  ["Lifesaving Sport FUNdamentals", "9–12 years", "BWG Leisure Centre", "$480 / 10 days · $432 / 9 days"],
].map(([title, age, place, price]) => program({ title, activity: "Camps", place, time: "Summer camp · dates vary by session", age, price, url: campsUrl }));

export const bwgMunicipalPrograms: Program[] = [...dropIns, ...lessonGroups, ...campRows,
  program({ title: "Aquatic Leadership Pathway", activity: "Swimming", place: "Bradford Lions Aquatic Centre", time: "2026 courses · eight certification levels", age: "12+ · prerequisites vary", price: "See current course fee", url: "https://www.townofbwg.com/recreation-culture/bwg-leisure-centre/swimming/aquatic-leadership/" }),
  program({ title: "BWG Leisure Centre Membership", activity: "Fitness", place: "BWG Leisure Centre", time: "Monthly and annual access", age: "All ages · rates vary", price: "From $20 monthly", url: membershipsUrl }),
  program({ title: "BWG Leisure Centre", activity: "Recreation", place: "471 West Park Avenue, Bradford", time: "Mon–Fri 6am–10pm · weekends 7:30am–5pm", age: "All ages", price: "Activity rates vary", url: leisureUrl }),
];
