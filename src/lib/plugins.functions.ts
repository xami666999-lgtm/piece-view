import { createServerFn } from "@tanstack/react-start";

export type PluginScraper = { id: string; name: string; languages: string };

export const readPlugin = createServerFn({ method: "GET" })
  .validator((input: { url?: string }) => {
    const url = String(input?.url || "").trim();
    if (!/^https:\/\/[^\s]{8,300}$/i.test(url)) throw new Error("Paste an https plugin manifest.");
    return { url };
  })
  .handler(async ({ data }): Promise<{ name: string; scrapers: PluginScraper[] }> => {
    const res = await fetch(data.url, {
      headers: { accept: "application/json", "user-agent": "PieceView" },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error("That plugin list did not answer.");
    const json = (await res.json()) as { name?: unknown; pluginName?: unknown; scrapers?: unknown };
    const rows = Array.isArray(json.scrapers) ? json.scrapers : [];
    const scrapers = rows.slice(0, 80).map((row, index) => {
      const item = row && typeof row === "object" ? (row as { id?: unknown; name?: unknown; contentLanguage?: unknown }) : {};
      const languages = Array.isArray(item.contentLanguage) ? item.contentLanguage.filter((lang) => typeof lang === "string").join(", ") : "";
      return {
        id: typeof item.id === "string" ? item.id.slice(0, 80) : `scraper-${index}`,
        name: typeof item.name === "string" && item.name.trim() ? item.name.trim().slice(0, 80) : "Scraper",
        languages: languages.slice(0, 80),
      };
    });
    const name = typeof json.name === "string" ? json.name : typeof json.pluginName === "string" ? json.pluginName : "Plugin";
    return { name: name.slice(0, 80), scrapers };
  });
