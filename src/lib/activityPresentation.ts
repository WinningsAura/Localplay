type ActivityRecord = { activity?: string; title?: string; org?: string; name?: string };

export function activityIcon(record: ActivityRecord, storedIcon = "") {
  const matches: Array<[RegExp, string]> = [
    [/hockey/, "🏒"],
    [/skating|figure skate|ice skate/, "⛸️"],
    [/swim|aquatic|natation|water polo/, "🏊"],
    [/soccer|\bfootball\b/, "⚽"],
    [/basketball/, "🏀"],
    [/baseball|softball|t-?ball/, "⚾"],
    [/volleyball/, "🏐"],
    [/badminton/, "🏸"],
    [/tennis|pickleball|racquet/, "🎾"],
    [/golf/, "⛳"],
    [/gymnast/, "🤸"],
    [/martial|karate|taekwondo|judo|jiu.?jitsu|kung fu/, "🥋"],
    [/boxing|kickbox/, "🥊"],
    [/coding|robot|programming|stem|artificial intelligence|\bai\b/, "🤖"],
    [/dance|ballet|danse/, "💃🕺"],
    [/yoga|pilates|mindfulness/, "🧘"],
    [/fitness|strength|conditioning|workout|aerobic|zumba/, "💪"],
    [/music|piano|guitar|singing|choir/, "🎵"],
    [/art|paint|drawing|craft|pottery/, "🎨"],
    [/theatre|theater|drama|acting/, "🎭"],
    [/camp/, "🏕️"],
    [/cycling|bike|bicycle/, "🚲"],
    [/climb/, "🧗"],
    [/equestrian|horse|riding/, "🐎"],
    [/lacrosse/, "🥍"],
    [/curling/, "🥌"],
    [/skiing|cross.?country ski/, "🎿"],
    [/snowboard/, "🏂"],
    [/preschool|toddler|early years|childcare/, "🧸"],
    [/tutor|education|learning|language|math|science/, "📚"],
  ];
  // Titles and organization names are more trustworthy than a broad or
  // incorrectly inferred stored activity (for example, a robotics result
  // accidentally categorized as Dance during discovery).
  const specificValue = `${record.title || ""} ${record.name || ""} ${record.org || ""}`.toLowerCase();
  const activityValue = String(record.activity || "").toLowerCase();
  const matched = matches.find(([pattern]) => pattern.test(specificValue)) || matches.find(([pattern]) => pattern.test(activityValue));
  if (matched) return matched[1];
  return storedIcon && storedIcon !== "🎯" && storedIcon !== "🏃" ? storedIcon : "👧👦";
}
