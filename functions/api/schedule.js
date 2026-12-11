const scheduleUrl = "https://www.thesportsdb.com/api/v1/json/123/eventsnext.php?id=135302";

export async function onRequestGet() {
  const upstream = await fetch(scheduleUrl, {
    headers: {       Accept: "application/json",       "User-Agent": "Mozilla/5.0 (compatible; PortowyWynik/1.0; +https://github.com/kcm1948ps-ai/portowywynik)",       Referer: "https://www.thesportsdb.com/"     },
    cf: { cacheTtl: 3600, cacheEverything: true }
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
