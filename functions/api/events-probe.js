const url = "https://ekstraklasa.org/mecz/ddf3ed19-9885-49ca-a3cf-3b4acd91cfbd/pogon-szczecin-gornik-zabrze/przeglad/";
const markers = ["E. Prekop", "53'", "83'", "Żółta kartka", "czerwona kartka", "karny"];

export async function onRequestGet() {
  const response = await fetch(url, { headers: { Accept: "text/html" } });
  const html = await response.text();
  const index = html.indexOf("E. Prekop");
  return Response.json({
    status: response.status,
    bytes: new TextEncoder().encode(html).length,
    markers: Object.fromEntries(markers.map((marker) => [marker, html.includes(marker)])),
    goalExcerpt: index < 0 ? null : html.slice(Math.max(index - 120, 0), index + 180)
  }, { headers: { "Cache-Control": "no-store" } });
}
