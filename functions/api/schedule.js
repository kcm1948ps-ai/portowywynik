const scheduleUrl = "https://www.thesportsdb.com/api/v1/json/123/eventsnext.php?id=135302";

export async function onRequestGet() {
  const upstream = await fetch(scheduleUrl, {
    headers: { Accept: "application/json" },
    cf: { cacheTtl: 60, cacheEverything: true }
  });

  if (!upstream.ok) {
    return Response.json(
      { error: `TheSportsDB returned HTTP ${upstream.status}` },
      { status: 502, headers: { "Cache-Control": "no-store" } }
    );
  }

  return new Response(await upstream.text(), {
    headers: {
      "Content-Type": upstream.headers.get("Content-Type") || "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=60"
    }
  });
}
