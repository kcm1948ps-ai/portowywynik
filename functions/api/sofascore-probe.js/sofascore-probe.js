const scheduleUrl = "https://www.sofascore.com/api/v1/team/3117/events/next/0";

export async function onRequestGet() {
  try {
    const upstream = await fetch(scheduleUrl, {
      headers: {
        Accept: "application/json",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
        Origin: "https://www.sofascore.com",
        Referer: "https://www.sofascore.com/"
      },
      cf: { cacheTtl: 300, cacheEverything: true }
    });

    if (!upstream.ok) {
      return Response.json(
        { error: `SofaScore returned HTTP ${upstream.status}` },
        { status: 502, headers: { "Cache-Control": "no-store" } }
      );
    }

    return new Response(await upstream.text(), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=60"
      }
    });
  } catch (error) {
    console.error("SofaScore probe failed", error);
    return Response.json(
      { error: "SofaScore request failed" },
      { status: 502, headers: { "Cache-Control": "no-store" } }
    );
  }
}
