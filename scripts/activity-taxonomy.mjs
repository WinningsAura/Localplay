// Curated for local recreation discovery. Keep terms broad enough to identify
// real providers without issuing separate searches for every narrow variation.
const groups = {
  "Team Sports": "Soccer,Basketball,Baseball,Softball,Cricket,Volleyball,Beach volleyball,Ice hockey,Ball hockey,Field hockey,Ringette,Lacrosse,Rugby,Flag football,Ultimate Frisbee,Handball,Dodgeball,Multi-sport",
  "Racquet & Target Sports": "Tennis,Badminton,Pickleball,Table tennis,Squash,Racquetball,Archery,Bowling,Golf,Disc golf,Fencing",
  "Athletics & Cycling": "Track & field,Cross-country,Running,Triathlon,Cycling,BMX,Mountain biking,Skateboarding,Roller skating,Weightlifting,Sports conditioning",
  "Swimming & Water": "Swimming,Learn-to-swim,Competitive swimming,Diving,Water polo,Artistic swimming,Lifesaving,Aqua fitness,Canoeing,Kayaking,Paddleboarding,Sailing,Rowing,Dragon boating",
  "Ice & Snow": "Recreational skating,Figure skating,Speed skating,Ice dancing,Curling,Skiing,Cross-country skiing,Snowboarding,Snowshoeing",
  "Gymnastics & Fitness": "Gymnastics,Rhythmic gymnastics,Trampoline,Tumbling,Acrobatics,Parkour,Ninja training,Cheerleading,Aerial arts,Kids fitness,Yoga,Pilates,Dance fitness",
  "Martial Arts": "Karate,Taekwondo,Judo,Brazilian Jiu-Jitsu,Kung Fu,Aikido,Muay Thai,Kickboxing,Boxing,Self-defence",
  Dance: "Ballet,Jazz,Hip-hop,Contemporary,Modern dance,Tap,Acro dance,Lyrical,Musical theatre dance,Ballroom,Latin dance,Bhangra,Bollywood,Indian classical dance,Creative movement",
  "Arts & Crafts": "Drawing,Painting,Digital art,Photography,Sculpture,Pottery,Ceramics,Paper crafts,Jewellery making,Sewing,Knitting,Crochet,Woodworking,Model making,DIY crafts",
  "Theatre & Music": "Acting,Drama,Theatre,Musical theatre,Improv,Puppetry,Storytelling,Circus arts,Public speaking,Piano,Guitar,Ukulele,Violin,Cello,Flute,Saxophone,Drums,Singing,Choir,Music production",
  "STEM & Learning": "STEM,Science experiments,Robotics,Coding,Programming,Game development,Engineering,3D printing,Astronomy,Math,Reading,Writing,English,French,Tutoring,Homework clubs,Financial literacy,Chess",
  "Outdoor & Nature": "Hiking,Camping,Nature clubs,Orienteering,Geocaching,Rock climbing,Bouldering,Ziplining,Ropes courses,Obstacle courses,Survival skills,Horseback riding,Farm camps,Animal care,Gardening,Conservation,Fishing",
  "Camps & Recreation": "Summer camps,March Break camps,Winter Break camps,PA Day camps,Day camps,Overnight camps,Leadership camps,Teen camps,Indoor playground,Trampoline parks,Climbing gyms,Family workshops,Parent & tot,Storytime,Playgroups",
  "Life Skills & Inclusive": "Cooking,Baking,First aid,Babysitting,Leadership,Para-sports,Accessible recreation,Therapeutic recreation,Special-needs programs,Sensory-friendly activities",
};

export const activityTaxonomy = Object.fromEntries(
  Object.entries(groups).map(([group, activities]) => [group, activities.split(",").map((activity) => activity.trim())]),
);

export const activitySearchTerms = [...new Set(Object.values(activityTaxonomy).flat())];
