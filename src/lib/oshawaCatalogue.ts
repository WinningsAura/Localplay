import { ageFromTitle } from "./programDetails";

export type OshawaCourse = {
  id: string; url: string; title: string; price: string; spaces: string; start: string; end: string; categories: string[];
  sessions: { day: string; start: string; end: string; room: string; facility: string }[];
};

const activities: [RegExp, string, string, string][] = [
  [/\bcamp\b|extended supervision/i, "Camps", "🏕️", "#e8f3d9"],
  [/first[ -]aid|\bcpr\b|lifeguard|lifesaving|bronze|swim instructor/i, "Lifeguarding and First Aid", "🛟", "#dff5f1"],
  [/aquafit/i, "Aquafit", "🏊", "#dff5f1"],
  [/swim|diving/i, "Swimming", "🏊", "#dff5f1"],
  [/hockey/i, "Hockey", "🏒", "#e6edff"],
  [/skat(?:e|ing)/i, "Skating", "⛸️", "#e6edff"],
  [/curling/i, "Curling", "🥌", "#e6edff"],
  [/soccer/i, "Soccer", "⚽", "#e8f3d9"],
  [/basketball/i, "Basketball", "🏀", "#fff2c9"],
  [/volleyball/i, "Volleyball", "🏐", "#fff2c9"],
  [/cricket/i, "Cricket", "🏏", "#e8f3d9"],
  [/t-?ball|baseball/i, "Baseball", "⚾", "#e8f3d9"],
  [/badminton/i, "Badminton", "🏸", "#e8f3d9"],
  [/pickleball/i, "Pickleball", "🎾", "#e8f3d9"],
  [/judo/i, "Judo", "🥋", "#fff2c9"],
  [/totnastics|gymnast|\bacro\b/i, "Gymnastics", "🤸", "#eee9ff"],
  [/dance|dancing|ballet|hip hop/i, "Dance", "💃🕺", "#eee9ff"],
  [/yogi|yoga/i, "Yoga", "🧘", "#fff2c9"],
  [/pilates/i, "Pilates", "🧘", "#fff2c9"],
  [/robot|\bcode\b|\bcoding\b|\btech\b/i, "Coding and Robotics", "🤖", "#e6edff"],
  [/\bstea?m\b/i, "STEM", "🔬", "#e6edff"],
  [/young engineer|\bscience\b|makey|robotics|engineering/i, "STEM", "🔬", "#e6edff"],
  [/video game|computer animation|3d character/i, "Coding and Robotics", "🤖", "#e6edff"],
  [/home alone|babysit/i, "Home Alone and Babysitting", "🏠", "#fff2c9"],
  [/karate|taekwondo|kickbox|capoeira|jiu|martial/i, "Martial Arts", "🥋", "#fff2c9"],
  [/table tennis|ping pong/i, "Table Tennis", "🏓", "#e8f3d9"],
  [/\btennis\b/i, "Tennis", "🎾", "#e8f3d9"],
  [/shinny|stick and puck|puck & shoot/i, "Hockey", "🏒", "#e6edff"],
  [/\bchess\b/i, "Chess", "♟️", "#eee9ff"],
  [/ukulele|piano|\bdrum/i, "Music", "🎵", "#eee9ff"],
  [/guitar|music|singing/i, "Music", "🎵", "#eee9ff"],
  [/\bart\b|\barts\b|artists|paint|draw|pottery|anime|claymation|comic|crafty|water ?colour|sewing|jewel|rug hook|card making|workshop making|pillow making|towel making|\bknit/i, "Arts", "🎨", "#ffe9e3"],
  [/actors|acting|theatre/i, "Theatre", "🎭", "#ffe9e3"],
  [/chefs|cooking|in the kitchen/i, "Cooking", "🍳", "#fff2c9"],
  [/fitness|\bfit\b|bootcamp|cardio|bodymax|\bab attack|body burn|\bcycle\b|box and burn|mix it up|strength|zumba|stretch|balance and stability|x-fitt|circuit|kettlebell|\bhiit\b|movement monkeys/i, "Fitness", "💪", "#fff2c9"],
];

/** Names an activity from a program's own title. */
export function activityFromTitle(title: string) {
  const [, activity, emoji, accent] = activities.find(([pattern]) => pattern.test(title)) || [null, "Recreation", "👧👦", "#e6edff"];
  return { activity, emoji, accent };
}

const withoutWeekday = (date: string) => date.replace(/^[A-Z][a-z]+day,\s*/, "");

/** Turns a course into a LocalPlay program using only what the catalogue states. */
export function programFromCourse(course: OshawaCourse) {
  const title = course.title.replace(/\s*★\s*$/, "").trim();
  const { activity, emoji, accent } = activityFromTitle(title);
  const times = [...new Set(course.sessions.map(({ day, start, end }) => `${day} · ${start}–${end}`))];
  const rooms = [...new Set(course.sessions.map(({ room, facility }) => room.includes(facility) ? room : [room, facility].filter(Boolean).join(", ")))];
  // Camps use many rooms in one building, so the building is more useful than the list.
  const places = rooms.length > 2 ? [...new Set(course.sessions.map(({ facility }) => facility))] : rooms;
  const dates = [course.start && `Starts ${withoutWeekday(course.start)}`, course.end && course.end !== course.start && `ends ${withoutWeekday(course.end)}`].filter(Boolean);
  return {
    title, org: "City of Oshawa", url: course.url, activity, province: "Ontario", municipality: "Oshawa", emoji, accent,
    place: places.join("; ") || "Oshawa",
    time: [times.join("; "), ...dates].filter(Boolean).join(" · ") || "See source for current schedule",
    age: ageFromTitle(title)?.value || "See source for age details",
    price: /^\$\d/.test(course.price) ? course.price : "See current fee",
    availability: course.spaces === "0" ? "Waitlist / full" : /^\d+$/.test(course.spaces) ? `${course.spaces} ${course.spaces === "1" ? "space" : "spaces"}` : "Check availability",
    source: "Official registration catalogue",
  };
}
