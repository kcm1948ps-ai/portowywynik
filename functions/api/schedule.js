const scheduleUrl = "https://ekstraklasa.org/terminarz/";
const origin = "https://ekstraklasa.org";

function decodeText(value) {
  return value
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function getTeam(anchorHtml) {
  const paragraphs = Array.from(anchorHtml.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/g));
  const image = anchorHtml.match(/<img\b[^>]*src="([^"]+)"/);
  return {
    name: paragraphs.length ? decodeText(paragraphs[paragraphs.length - 1][1]) : "",
    badge: image ? image[1].replace(/&amp;/g, "&") : ""
  };
}

function makeUtcTimestamp(year, month, day, hour, minute) {
  const localAsUtc = Date.UTC(year, month - 1, day, hour, minute);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Warsaw",
    timeZoneName: "shortOffset"
  }).formatToParts(new Date(localAsUtc));
  const zone = parts.find(part => part.type === "timeZoneName")?.value || "GMT+1";
  const offset = zone.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);
  if (!offset) throw new Error(`Nieobsługiwana strefa czasu: ${zone}`);
  const sign = offset[1] === "+" ? 1 : -1;
  const minutesOffset = sign * (Number(offset[2]) * 60 + Number(offset[3] || 0));
  return new Date(localAsUtc - minutesOffset * 60_000).toISOString();
}

async function getSchedulePage() {
  const response = await fetch(scheduleUrl, {
    headers: { Accept: "text/html" },
    cf: { cacheTtl: 60, cacheEverything: true }
  });
  if (!response.ok) throw new Error(`Ekstraklasa returned HTTP ${response.status}`);
  return response.text();
}

function parseFixture(html) {
  const links = Array.from(html.matchAll(/<a\b[^>]*href="(\/mecz\/[^\"]*pogon-szczecin[^\"]*\/(?:relacja|statystyki|przeglad)\/)"[^>]*>/gi));
  if (!links.length) throw new Error("Nie znaleziono meczu Pogoni w terminarzu Ekstraklasy");

  const link = links[0];
  const cardStart = html.lastIndexOf('<div class="relative w-full">', link.index);
  if (cardStart < 0) throw new Error("Nie znaleziono karty meczu Pogoni");
  const card = html.slice(cardStart, link.index);
  const teams = Array.from(card.matchAll(/<a\b[^>]*href="\/kluby\/[^\"]+\/"[^>]*>([\s\S]*?)<\/a>/g))
    .map(match => getTeam(match[1]));
  if (teams.length < 2 || !teams[0].name || !teams[1].name) {
    throw new Error("Nie udało się odczytać nazw lub herbów drużyn");
  }

  const venueMatch = card.match(/<p\b[^>]*text-center[^>]*>([\s\S]*?)<\/p>/);
  const timeMatch = card.match(/<span\b[^>]*>\s*(\d{1,2}:\d{2})\s*<\/span>/);
  const dateMatch = card.match(/<span\b[^>]*>\s*(\d{1,2})\.(\d{1,2})\s*<\/span>/);
  const title = html.match(/<title>[^<]*?(\d{4})-(\d{4})/i);
  if (!title) {
    throw new Error("Brak stadionu, daty lub godziny meczu w terminarzu");
  }

  const day = dateMatch ? Number(dateMatch[1]) : 1;
  const month = dateMatch ? Number(dateMatch[2]) : 1;
  const year = Number(title[1]) + (month < 7 ? 1 : 0);
  const [hour, minute] = timeMatch ? timeMatch[1].split(":").map(Number) : [0, 0];
  const matchPath = link[1];
  const id = matchPath.match(/\/mecz\/([0-9a-f-]{36})\//i)?.[1];
  if (!id) throw new Error("Nie udało się odczytać identyfikatora meczu");

  const pageText = decodeText(card);
  const scoreMatch = card.match(/<span\b[^>]*>(\d+)<\/span><span\b[^>]*>\s*:\s*<\/span><span\b[^>]*>(\d+)<\/span>/);
  return {
    id,
    matchPath,
    live: /na żywo/i.test(pageText) && /\/relacja\/$/i.test(matchPath),     finished: /zakończony/i.test(pageText),
    strTimestamp: dateMatch && timeMatch ? makeUtcTimestamp(year, month, day, hour, minute) : null,
    strLeague: "Ekstraklasa",
    strVenue: /na żywo/i.test(pageText) ? (teams[0].name === "Legia Warszawa" ? "Warszawa, Stadion Miejski Legii Warszawa im. Marszałka J. Piłsudskiego" : teams[0].name === "Pogoń Szczecin" ? "Szczecin, Stadion Miejski im. Floriana Krygiera" : "Stadion nieznany") : venueMatch ? decodeText(venueMatch[1]) : "Stadion nieznany",
    strHomeTeam: teams[0].name,
    strAwayTeam: teams[1].name,
    strHomeTeamBadge: teams[0].badge,
    strAwayTeamBadge: teams[1].badge,
    homeScore: scoreMatch?.[1] || "0",
    awayScore: scoreMatch?.[2] || "0"
  };
}

function parseLiveEvent(html, fixture) {
  const text = decodeText(html);
  const clock = text.match(/(\d{1,2}(?:\+\d{1,2})?)\s*['’]\s*Na żywo/i);
  const scorePattern = new RegExp(
    `${fixture.strHomeTeam.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s+(\\d+)\\s*:\\s*(\\d+)\\s+${fixture.strAwayTeam.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`,
    "i"
  );
  const score = text.match(scorePattern);
  const status = {
    type: { state: "in", shortDetail: "Na żywo" },
    displayClock: clock ? `${clock[1]}'` : /przerwa/i.test(text) ? "Przerwa" : "Na żywo"
  };

  return {
    id: fixture.id,
    date: fixture.strTimestamp,
    minuteOnly: true,
    competitions: [{
      status,
      venue: { fullName: fixture.strVenue },
      competitors: [
        {
          homeAway: "home",
          score: score?.[1] || fixture.homeScore,
          team: { displayName: fixture.strHomeTeam, logo: fixture.strHomeTeamBadge }
        },
        {
          homeAway: "away",
          score: score?.[2] || fixture.awayScore,
          team: { displayName: fixture.strAwayTeam, logo: fixture.strAwayTeamBadge }
        }
      ]
    }]
  };
}

function parseGoals(html, fixture) {
  const rows = Array.from(html.matchAll(/<div class="flex min-w-0 flex-1 flex-col items-(start|end) justify-center md:items-center md:gap-1"><p\b[^>]*>([\s\S]*?)<\/p><\/div>/g));
  const goals = [];
  for (const row of rows) {
    const spans = Array.from(row[2].matchAll(/<span\b[^>]*>([^<]+)<\/span>/g)); const scorer = decodeText(spans[0]?.[1] || "");
    const details = spans.slice(1).map(span => decodeText(span[1])).join(" ");
    const minutes = Array.from(details.matchAll(/(\d{1,2}(?:\+\d{1,2})?)\s*['’]/g));
    for (const minute of minutes) {
      goals.push({
        time: { displayValue: `${minute[1]}'` },
        type: { text: "Gol" },
        text: scorer,         team: { displayName: row[1] === "start" ? fixture.strHomeTeam : fixture.strAwayTeam }
      });
    }
  }
  return goals;
}

async function getMatchPage(path) {
  const response = await fetch(new URL(path, origin), {
    headers: { Accept: "text/html" },
    cf: { cacheTtl: 10, cacheEverything: true }
  });
  if (!response.ok) throw new Error(`Centrum meczu Ekstraklasy zwróciło HTTP ${response.status}`);
  return response.text();
}

export async function onRequestGet({ request }) {
  const url = new URL(request.url);
  const mode = url.searchParams.get("mode") || "schedule";
  const page = await getSchedulePage();
  const fixture = parseFixture(page);

  if (mode === "schedule" && !url.searchParams.has("event")) {
    return Response.json({ events: [fixture] }, {
      headers: { "Cache-Control": "public, max-age=60" }
    });
  }

  if (mode === "live") {
    if (!fixture.live) {
      return Response.json({ events: [] }, {
        headers: { "Cache-Control": "public, max-age=10" }
      });
    }
    const matchPage = await getMatchPage(fixture.matchPath);
    return Response.json({ events: [parseLiveEvent(matchPage, fixture)] }, {
      headers: { "Cache-Control": "public, max-age=10" }
    });
  }

  if (url.searchParams.has("event")) {
    const eventId = url.searchParams.get("event");
    if (eventId !== fixture.id) {
      return Response.json({ commentary: [] }, {
        headers: { "Cache-Control": "public, max-age=10" }
      });
    }
    const matchPage = await getMatchPage(fixture.matchPath);
    return Response.json({ commentary: parseGoals(matchPage, fixture) }, {
      headers: { "Cache-Control": "public, max-age=10" }
    });
  }

  return Response.json({ error: "Nieobsługiwany tryb terminarza" }, { status: 400 });
}
