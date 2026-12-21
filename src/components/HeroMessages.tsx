"use client";

import { KeyboardEvent, useState } from "react";

const messages = [
  { eyebrow: "FOR NEW RESIDENTS", shortLabel: "New residents", tone: "newcomers", title: <>Feel at home in your <em>new community.</em></>, description: "Explore your new community, discover activities and build routines for you and your family in one welcoming place." },
  { eyebrow: "FOR EXISTING RESIDENTS", shortLabel: "Existing residents", tone: "residents", title: <><span className="headlineLine">See your neighbourhood</span>{" "}<em className="headlineLine">with fresh eyes.</em></>, description: "Discover more nearby programs and follow your community for what opens next." },
  { eyebrow: "FOR EVERY COMMUNITY", shortLabel: "Every community", tone: "community", title: <>Find something you&apos;ll <em>love to do.</em></>, description: "Explore local sports, recreation, classes and organizations—wherever you call home." },
];

export default function HeroMessages() {
  const [activeIndex, setActiveIndex] = useState(0);
  const active = messages[activeIndex];

  function moveTab(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = messages.length - 1;
    let next = index;
    if (event.key === "ArrowRight") next = index === last ? 0 : index + 1;
    else if (event.key === "ArrowLeft") next = index === 0 ? last : index - 1;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = last;
    else return;
    event.preventDefault();
    setActiveIndex(next);
    document.getElementById(`localplay-audience-tab-${next}`)?.focus();
  }

  return <div className="heroMessages" aria-label="Who LocalPlay is for">
    <div className="heroAudienceTabs" role="tablist" aria-label="Choose an audience">
      {messages.map((message, index) => (
        <button
          id={`localplay-audience-tab-${index}`}
          className={`${message.tone}${index === activeIndex ? " active" : ""}`}
          type="button"
          role="tab"
          tabIndex={index === activeIndex ? 0 : -1}
          aria-selected={index === activeIndex}
          aria-controls={`localplay-audience-panel-${index}`}
          onClick={() => setActiveIndex(index)}
          onKeyDown={(event) => moveTab(event, index)}
          key={message.eyebrow}
        >
          {message.shortLabel}
        </button>
      ))}
    </div>
    <article
      className={`heroMessage ${active.tone}`}
      id={`localplay-audience-panel-${activeIndex}`}
      role="tabpanel"
      aria-labelledby={`localplay-audience-tab-${activeIndex}`}
      key={active.eyebrow}
    >
      <div className="heroCopy">
        <div className="heroAudience">{active.eyebrow}</div>
        <h1>{active.title}</h1>
        <p>{active.description}</p>
      </div>
    </article>
  </div>;
}
