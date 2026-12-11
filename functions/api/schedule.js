const scheduleUrl = "https://ekstraklasa.org/terminarz/";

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
  if (!venueMatch || !timeMatch || !dateMatch || !title) {
    throw new Error("Brak stadionu, daty lub godziny meczu w terminarzu");
  }

  const day = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const year = Number(title[1]) + (month < 7 ? 1 : 0);
  const [hour, minute] = timeMatch[1].split(":").map(Number);
  const matchPath = link[1];
  const id = matchPath.match(/\/mecz\/([0-9a-f-]{36})\//i)?.[1];
  if (!id) throw new Error("Nie udało się odczytać identyfikatora meczu");

  return {
    id,
    matchPath,
    strTimestamp: makeUtcTimestamp(year, month, day, hour, minute),
    strLeague: "Ekstraklasa",
    strVenue: decodeText(venueMatch[1]),
    strHomeTeam: teams[0].name,
    strAwayTeam: teams[1].name,
    strHomeTeamBadge: teams[0].badge,
    strAwayTeamBadge: teams[1].badge
  };
}

export async function onRequestGet() {
  const upstream = await fetch(scheduleUrl, {
    headers: { Accept: "text/html" },
    cf: { cacheTtl: 60, cacheEverything: true }
  });

  if (!upstream.ok) {
    return Response.json(
      { error: `Ekstraklasa returned HTTP ${upstream.status}` },
      { status: 502, headers: { "Cache-Control": "no-store" } }
    );
  }

  const fixture = parseFixture(await upstream.text());
  return Response.json({ events: [fixture] }, {
    headers: { "Cache-Control": "public, max-age=60" }
  });
}
