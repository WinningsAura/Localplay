"""Usage: build-nearby-places.py OVERPASS_JSON OUT_JSON

Turns an OpenStreetMap export ({province code: [elements]}) into data/nearby-places.json.
Each row: [id, name, activities, latitude, longitude, address, town, province, phone, website].
"""
import json, re, sys
from urllib.parse import urlsplit

PROVINCES = {"ON": "Ontario", "QC": "Quebec", "BC": "British Columbia", "AB": "Alberta", "MB": "Manitoba", "SK": "Saskatchewan", "NS": "Nova Scotia", "NB": "New Brunswick", "NL": "Newfoundland and Labrador", "PE": "Prince Edward Island", "YT": "Yukon", "NT": "Northwest Territories", "NU": "Nunavut"}
SPORTS = {"ice_hockey": "Hockey", "hockey": "Hockey", "ice_skating": "Skating", "figure_skating": "Skating", "skating": "Skating", "swimming": "Swimming", "soccer": "Soccer", "basketball": "Basketball", "baseball": "Baseball", "softball": "Baseball", "volleyball": "Volleyball", "badminton": "Badminton", "tennis": "Tennis", "pickleball": "Pickleball", "squash": "Squash", "table_tennis": "Table Tennis", "golf": "Golf", "gymnastics": "Gymnastics", "martial_arts": "Martial Arts", "karate": "Karate", "taekwondo": "Taekwondo", "judo": "Judo", "brazilian_jiu-jitsu": "Martial Arts", "aikido": "Martial Arts", "boxing": "Boxing", "kickboxing": "Kickboxing", "dance": "Dance", "yoga": "Yoga", "pilates": "Pilates", "fitness": "Fitness", "crossfit": "Fitness", "climbing": "Climbing", "cycling": "Cycling", "bmx": "Cycling", "equestrian": "Horse Riding", "curling": "Curling", "lacrosse": "Lacrosse", "football": "Football", "canadian_football": "Football", "american_football": "Football", "rugby": "Rugby", "rugby_union": "Rugby", "cricket": "Cricket", "archery": "Archery", "rowing": "Rowing", "sailing": "Sailing", "canoe": "Paddling", "kayak": "Paddling", "skiing": "Skiing", "running": "Running", "athletics": "Athletics", "10pin": "Bowling", "9pin": "Bowling", "5pin": "Bowling", "bowls": "Lawn Bowling", "fencing": "Fencing", "trampoline": "Gymnastics", "chess": "Chess", "skateboard": "Skateboarding", "roller_skating": "Skating"}
LEISURE = {"ice_rink": ["Skating", "Hockey"], "swimming_pool": ["Swimming"], "dance": ["Dance"], "horse_riding": ["Horse Riding"], "golf_course": ["Golf"], "bowling_alley": ["Bowling"], "fitness_centre": ["Fitness"], "trampoline_park": ["Trampoline"], "water_park": ["Water Park"], "hackerspace": ["Workshops"], "sports_centre": ["Recreation"], "sports_hall": ["Recreation"]}
AMENITY = {"dancing_school": ["Dance"], "music_school": ["Music"], "arts_centre": ["Arts"], "community_centre": ["Recreation"], "social_centre": ["Recreation"]}
CLUBS = {"sport", "scout", "youth", "dance", "music", "chess", "art", "culture", "photography", "gardening", "hiking", "cycling", "theatre", "computer", "games", "board_games", "astronomy", "sailing", "nature", "ski", "crafts", "tennis", "golf", "curling", "rowing", "seniors"}
CLUB_NAMES = {"scout": "Scouting", "music": "Music", "dance": "Dance", "chess": "Chess", "art": "Arts", "theatre": "Theatre", "cycling": "Cycling", "hiking": "Hiking", "tennis": "Tennis", "golf": "Golf", "curling": "Curling", "rowing": "Rowing", "sailing": "Sailing", "ski": "Skiing", "photography": "Photography", "gardening": "Gardening", "seniors": "Seniors"}
FROM_NAME = [(r"\bcurling\b", "Curling"), (r"\barena|ar[ée]na\b", "Hockey"), (r"\baquatic|\bpool\b|piscine|natation", "Swimming"), (r"taekwon", "Taekwondo"), (r"\bkarate\b", "Karate"), (r"martial|jiu.?jitsu|\bdojo\b", "Martial Arts"), (r"\byoga\b", "Yoga"), (r"gymnast", "Gymnastics"), (r"\bdanc|\bdanse|ballet", "Dance"), (r"tennis", "Tennis"), (r"pickleball", "Pickleball"), (r"climb|boulder|escalade", "Climbing"), (r"soccer", "Soccer"), (r"\bgolf\b", "Golf"), (r"music|musique", "Music")]
SOCIAL = re.compile(r"(?:^|\.)(?:facebook|instagram|youtube|youtu|twitter|x|tiktok|yelp|tripadvisor|wikipedia|google|linkedin)\.", re.I)
CLOSED = re.compile(r"\b(?:closed|former|abandoned|ferm[ée])\b", re.I)

def website(tags):
    value = (tags.get("website") or tags.get("contact:website") or tags.get("url") or "").split(";")[0].strip()
    if value and "://" not in value: value = "https://" + value
    parts = urlsplit(value) if value else None
    if not parts or parts.scheme not in ("http", "https") or "." not in (parts.hostname or "") or parts.username or SOCIAL.search(parts.hostname) or len(value) > 200: return ""
    return value

def row(element, code):
    tags = element.get("tags", {})
    name = re.sub(r"\s+", " ", tags.get("name:en") or tags.get("name", "")).strip()
    where = element.get("center") or element
    if len(name) < 4 or "lat" not in where or CLOSED.search(name): return None
    if tags.get("access") in ("private", "no") or tags.get("opening_hours") in ("closed", "off") or any(key.startswith(("disused", "abandoned", "demolished")) for key in tags): return None
    club, leisure, amenity = tags.get("club", ""), tags.get("leisure", ""), tags.get("amenity", "")
    if club and not leisure and not amenity and not (CLUBS & set(club.split(";"))) and not tags.get("sport"): return None
    if leisure in ("escape_game", "adult_gaming_centre") or tags.get("shop") or amenity in ("school", "bar", "pub", "restaurant", "nightclub", "university", "college"): return None
    # A bare field, court or backyard pool is not somewhere to ask about programs.
    if leisure in ("pitch", "track", "park", "stadium", "slipway", "marina") or (leisure == "swimming_pool" and not website(tags)): return None
    activities = [SPORTS[item] for item in re.split(r"[;,]\s*", tags.get("sport", "")) if item in SPORTS]
    activities += [CLUB_NAMES[item] for item in club.split(";") if item in CLUB_NAMES]
    activities += [label for pattern, label in FROM_NAME if re.search(pattern, name, re.I)]
    if not activities or leisure in ("fitness_centre", "ice_rink", "dance"): activities += LEISURE.get(leisure, AMENITY.get(amenity, ["Recreation"]))
    street = " ".join(filter(None, (tags.get("addr:housenumber"), tags.get("addr:street"))))
    phone = (tags.get("phone") or tags.get("contact:phone") or "").split(";")[0].strip()[:25]
    return [f"{element['type'][0]}{element['id']}", name[:120], list(dict.fromkeys(activities))[:5], round(where["lat"], 5), round(where["lon"], 5), street[:100], tags.get("addr:city", "")[:60], PROVINCES[code], phone, website(tags)]

source, target = sys.argv[1:3]
rows, seen = [], set()
for code, elements in json.load(open(source)).items():
    for element in elements:
        item = row(element, code)
        if not item: continue
        key = (item[1].lower(), round(item[3], 2), round(item[4], 2))
        if key in seen or item[0] in seen: continue
        seen |= {key, item[0]}; rows.append(item)
rows.sort(key=lambda item: item[0])
with open(target, "w") as out:
    out.write("[\n" + ",\n".join(json.dumps(item, ensure_ascii=False, separators=(",", ":")) for item in rows) + "\n]\n")
print(len(rows), "places,", sum(bool(item[9]) for item in rows), "with a website")
