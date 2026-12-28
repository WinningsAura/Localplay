import assert from "node:assert/strict";
import test from "node:test";
import { programFromCourse, type OshawaCourse } from "./oshawaCatalogue";

const course: OshawaCourse = {
  id: "1", url: "https://register.oshawa.ca/OSHAWA/public/booking/CourseDetails/1", title: "Low Ratio Swim - Swimmer 1 (6-15 yrs) ★", price: "$192.00", spaces: "0",
  start: "Thursday, January 7, 2027", end: "Thursday, March 11, 2027", categories: ["PRSWIMLR"],
  sessions: [{ day: "Thursday", start: "6:25 PM", end: "6:55 PM", room: "Pool", facility: "Donevan Recreation Complex" }],
};

test("turns a course into a program", () => {
  const program = programFromCourse(course);
  assert.equal(program.title, "Low Ratio Swim - Swimmer 1 (6-15 yrs)");
  assert.equal(program.activity, "Swimming");
  assert.equal(program.age, "Ages 6–15");
  assert.equal(program.time, "Thursday · 6:25 PM–6:55 PM · Starts January 7, 2027 · ends March 11, 2027");
  assert.equal(program.place, "Pool, Donevan Recreation Complex");
  assert.equal(program.availability, "Waitlist / full");
});

test("names the activity from the course title only", () => {
  const activity = (title: string) => programFromCourse({ ...course, title }).activity;
  assert.equal(activity("Low-Intensity Recreational Soccer (18 yrs+)"), "Soccer");
  assert.equal(activity("March Break Hockey Camp (7-13 yrs)"), "Camps");
  assert.equal(activity("Swim Instructor (15 yrs+)"), "Lifeguarding and First Aid");
  assert.equal(activity("Aquafit - Deep Water (15 yrs+)"), "Aquafit");
  assert.equal(activity("Teach a Robot to Think STEM Workshop (7-12 yrs)"), "Coding and Robotics");
  assert.equal(activity("Dodgeball (7-12 yrs)"), "Recreation");
});

test("does not invent missing details", () => {
  const program = programFromCourse({ ...course, title: "Open Studio", price: "", spaces: "", start: "", end: "", sessions: [] });
  assert.deepEqual([program.age, program.price, program.time, program.availability], ["See source for age details", "See current fee", "See source for current schedule", "Check availability"]);
});
