import assert from "node:assert/strict";
import test from "node:test";
import { clearkeyConfig, newznabSearchUrl, parseNewznab, pickInstaller, playlistPlan, sabAddUrl, streamTaste } from "./house.ts";

test("stream taste boosts Dolby Vision and TrueHD only when asked", () => {
  assert.ok(streamTaste("Movie Dolby Vision", "dv") > streamTaste("Movie 1080p", "dv"));
  assert.equal(streamTaste("Movie Dolby Vision", ""), 0);
  assert.ok(streamTaste("TrueHD Atmos", "hd") > streamTaste("AAC", "hd"));
});

test("clear key accepts hex and a json license", () => {
  const hex = clearkeyConfig("00112233445566778899aabbccddeeff:ffeeddccbbaa99887766554433221100");
  assert.equal(hex?.kid.length, 22);
  assert.equal(hex?.key.length, 22);
  const json = clearkeyConfig(JSON.stringify({ keys: [{ kty: "oct", kid: hex?.kid, k: hex?.key }] }));
  assert.equal(json?.kid, hex?.kid);
  assert.equal(clearkeyConfig("nope"), null);
});

test("playlist plan picks the widest variant and then the segments", () => {
  const master = playlistPlan("#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=100\nlow.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=900\nhigh.m3u8\n", "https://cdn.example/live/master.m3u8");
  assert.equal(master.master, "https://cdn.example/live/high.m3u8");
  const media = playlistPlan("#EXTM3U\n#EXTINF:6,\nseg-1.ts\n#EXTINF:6,\nhttps://cdn.example/seg-2.ts\n", "https://cdn.example/live/high.m3u8");
  assert.deepEqual(media.segments, ["https://cdn.example/live/seg-1.ts", "https://cdn.example/seg-2.ts"]);
});

test("newznab json and rss both become download rows", () => {
  const json = parseNewznab(JSON.stringify({ channel: { item: [{ title: "Film", enclosure: { url: "https://idx.example/a.nzb", length: "1500000000" } }] } }));
  assert.equal(json[0]?.title, "Film");
  assert.equal(json[0]?.size, "1.5 GB");
  const rss = parseNewznab('<rss><channel><item><title><![CDATA[Show]]></title><enclosure url="https://idx.example/b.nzb" length="10"/></item></channel></rss>');
  assert.equal(rss[0]?.url, "https://idx.example/b.nzb");
  const search = new URL(newznabSearchUrl("https://idx.example/api", "secret", "Dune", "tt1160419"));
  assert.equal(search.searchParams.get("imdbid"), "1160419");
  const sab = new URL(sabAddUrl("http://127.0.0.1:8085", "key", "https://idx.example/a.nzb"));
  assert.equal(sab.searchParams.get("mode"), "addurl");
  assert.equal(sab.pathname, "/api");
});

test("installer pick follows the cpu", () => {
  const names = ["PieceView-Setup-1.27.0-arm64.exe", "PieceView-Setup-1.27.0-x64.exe", "notes.txt"];
  assert.equal(pickInstaller(names, "arm64"), "PieceView-Setup-1.27.0-arm64.exe");
  assert.equal(pickInstaller(names, "x64"), "PieceView-Setup-1.27.0-x64.exe");
  assert.equal(pickInstaller(["PieceView-Setup-1.7.0.exe"], "x64"), "PieceView-Setup-1.7.0.exe");
});
