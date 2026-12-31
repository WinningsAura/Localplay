"use client";

import { useEffect, useId, useState } from "react";
import { useSearchParams } from "next/navigation";
import { recordRecentSearch } from "../lib/browserHistory";
import { emitProductEvent } from "../lib/productEvents";
import { noteTypedSearch } from "../lib/searchEntry";

type Suggestion = { value: string; label: string };

type SearchFieldProps = {
  kind: "activity" | "location";
  label: string;
  name: string;
  placeholder: string;
  initialValue: string;
};

function SearchField({ kind, label, name, placeholder, initialValue }: SearchFieldProps) {
  const [value, setValue] = useState(initialValue);
  const [items, setItems] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const listboxId = `${useId().replace(/:/g, "")}-${kind}-suggestions`;

  useEffect(() => setValue(initialValue), [initialValue]);

  useEffect(() => {
    const query = value.trim();
    if (query.length < (kind === "location" ? 2 : 1)) {
      setItems([]);
      setActiveIndex(-1);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      fetch(`/api/search-suggestions?type=${kind}&q=${encodeURIComponent(query)}`, { signal: controller.signal })
        .then((response) => response.ok ? response.json() : { items: [] })
        .then((data) => {
          setItems(Array.isArray(data.items) ? data.items : []);
          setActiveIndex(-1);
        })
        .catch(() => undefined);
    }, 180);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [kind, value]);

  const choose = (item: Suggestion) => {
    setValue(item.value);
    setOpen(false);
    setActiveIndex(-1);
  };

  return (
    <label className="searchSuggestField">
      <span>{label}</span>
      <input
        name={name}
        value={value}
        onChange={(event) => {
          setValue(event.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => window.setTimeout(() => setOpen(false), 120)}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            setOpen(false);
            setActiveIndex(-1);
          } else if (items.length && event.key === "ArrowDown") {
            event.preventDefault();
            setOpen(true);
            setActiveIndex((current) => (current + 1) % items.length);
          } else if (items.length && event.key === "ArrowUp") {
            event.preventDefault();
            setOpen(true);
            setActiveIndex((current) => current <= 0 ? items.length - 1 : current - 1);
          } else if (event.key === "Enter" && open && activeIndex >= 0) {
            event.preventDefault();
            choose(items[activeIndex]);
          }
        }}
        aria-label={label === "What" ? "Activity" : "Location"}
        placeholder={placeholder}
        autoComplete="off"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open && items.length > 0}
        aria-controls={listboxId}
        aria-activedescendant={open && activeIndex >= 0 ? `${listboxId}-${activeIndex}` : undefined}
      />
      {open && items.length > 0 && (
        <div className="searchSuggestions" id={listboxId} role="listbox" aria-label={`${label} suggestions`}>
          {items.map((item, index) => (
            <button
              id={`${listboxId}-${index}`}
              type="button"
              role="option"
              tabIndex={-1}
              aria-selected={index === activeIndex}
              className={index === activeIndex ? "active" : ""}
              key={item.value}
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => choose(item)}
            >
              <span>{item.label}</span><b aria-hidden="true">↗</b>
            </button>
          ))}
        </div>
      )}
    </label>
  );
}

export default function VisitorSearchForm() {
  const params = useSearchParams();
  return (
    <form
      className="searchBox"
      action="/#discovery"
      method="get"
      onSubmit={(event) => {
        const data = new FormData(event.currentTarget);
        const activity = String(data.get("activity") || "");
        const location = String(data.get("location") || "");
        noteTypedSearch(activity, location);
        recordRecentSearch(activity, location);
        emitProductEvent("search_submitted", { surface: "hero" });
      }}
    >
      <SearchField kind="activity" label="What" name="activity" placeholder="Try gymnastics, fitness…" initialValue={params.get("activity") || ""} />
      <div className="divider" />
      <SearchField kind="location" label="Where" name="location" placeholder="City, metro, town or municipality" initialValue={params.get("location") || ""} />
      <button type="submit">Find activities <b>→</b></button>
    </form>
  );
}
