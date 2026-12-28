import assert from "node:assert/strict";
import test from "node:test";
import { ageFromTitle, publishedDropInFee } from "./dropInFees";

const fee = (municipality: string, title: string, activity: string, age = "All ages") => publishedDropInFee({ municipality, title, activity, age });

test("a town's published drop-in fees fill the ones its booking list leaves out", () => {
  assert.equal(fee("Barrie", "ARC PUBLIC SKATE", "Skating"), "Drop-in: child $2.40, youth $3.80, adult $5.10, senior $2.85");
  assert.equal(fee("Barrie", "HIIT", "Fitness", "Ages 13+"), "Drop-in: youth $6.20, adult $7.80, senior $6.45");
  assert.equal(fee("Barrie", "DROP-IN VOLLEYBALL", "Volleyball", "Ages 13–16"), "Drop-in: youth $3.80");
  assert.equal(fee("Barrie", "EBC FITNESS LANE SWIM 3L", "Swimming"), "Drop-in: child $4.30, youth $4.85, adult $5.95, senior $5.05");
  assert.equal(fee("Bradford West Gwillimbury", "Adult Skate (18+)", "Skating", "Ages 18+"), "Drop-in: adult $4.75, senior $4.00");
  assert.equal(fee("Bradford West Gwillimbury", "Parent & Child Skate (9 & Under)", "Skating", "Ages 9 and under"), "Drop-in: child $3.75, youth $4.00, adult $4.75, senior $4.00");
  assert.equal(fee("Bradford West Gwillimbury", "Adult Shinny (16+)", "Hockey"), "Drop-in: $5.75");
  assert.equal(fee("Bradford West Gwillimbury", "Family First Night FREE Leisure Swim", "Swimming"), "Free");
});

test("a fee the town's page does not clearly state stays unknown", () => {
  for (const title of ["ARC POOL AQUA FIT", "ARC FITNESS ORIENTATIONS", 'ARC HOLIDAY "BONUS" PUBLIC SKATE', "ZUMBA - SUMMER"]) assert.equal(fee("Barrie", title, "Fitness"), undefined, title);
  assert.equal(fee("Bradford West Gwillimbury", "Stick & Puck (Ages 10-12)", "Hockey"), undefined);
  assert.equal(fee("Orillia", "Public Skate", "Skating"), undefined);
});

test("ages are read from a title that states them", () => {
  assert.equal(ageFromTitle("Adult Skate (18+)"), "Ages 18+");
  assert.equal(ageFromTitle("55+ SHUFFLEBOARD PKV"), "Ages 55+");
  assert.equal(ageFromTitle("Stick & Puck (Ages 10-12)"), "Ages 10–12");
  assert.equal(ageFromTitle("Parent & Child Skate (9 & Under)"), "Ages 9 and under");
  assert.equal(ageFromTitle("OPEN SWIM - Slide 4:30-4:55 pm"), undefined);
  assert.equal(ageFromTitle("EBC OPEN SWIM - Small Pool and 3L"), undefined);
});
