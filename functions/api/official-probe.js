const pages = [
  {
    name: "official-home",
    url: "https://ekstraklasa.org/",
    markers: ["Pogoń Szczecin", "Legia Warszawa", "Stadion Miejski Legii Warszawa", "media.cms.ekstraklasa.org/teams/POG/"]
  },
  {
    name: "official-match-center",
    url: "https://ekstraklasa.org/mecz/fb0948ec-e4ed-4a7e-bb04-6c2907772541/legia-warszawa-pogon-szczecin/relacja/",
    markers: ["Pogoń Szczecin", "Legia Warszawa", "gole", "minuta", "wydarzenia"]
  }
];

export async function onRequestGet() {
  const results = await Promise.all(pages.map(async (page) => {
    const response = await fetch(page.url, {
      headers: { Accept: "text/html" }
    });
    const html = await response.text();
    return {
      page: page.name,
      status: response.status,
      bytes: new TextEncoder().encode(html).length,
      markers: Object.fromEntries(page.markers.map((marker) => [marker, html.includes(marker)]))
    };
  }));

  return Response.json(results, {
    headers: { "Cache-Control": "no-store" }
  });
}
