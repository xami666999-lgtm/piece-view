import assert from "node:assert/strict";
import test from "node:test";
import { chaptersFromBytes, introFromChapters, langHit, parseHlsChapters, pickZipEntry } from "../src/lib/markers.ts";

test("season pack picks the episode, not a longer number", () => {
  const names = ["Show.S01E02.srt", "Show.S01E20.srt", "Show.S02E02.srt"];
  assert.equal(pickZipEntry(names, 1, 2), "Show.S01E02.srt");
  assert.equal(pickZipEntry(names, 2, 2), "Show.S02E02.srt");
  assert.equal(pickZipEntry(["Episode 10.srt", "Episode 1.srt"], 0, 1), "Episode 1.srt");
});

test("hls chapter line and intro title", () => {
  const chapters = parseHlsChapters('#EXT-X-CHAPTER:TIME=12.5,TITLE="Intro"\n#EXT-X-CHAPTER:TIME=90,TITLE="Chapter 1"\n');
  assert.equal(chapters[0].title, "Intro");
  assert.deepEqual(introFromChapters(chapters), { start: 12.5, end: 90 });
});

test("quicktime chpl atom", () => {
  const title = new TextEncoder().encode("Intro");
  const body = new Uint8Array(4 + 1 + 8 + 1 + title.length);
  body[4] = 1;
  let cursor = 5;
  const ticks = Math.floor(12.5 * 10_000_000);
  let rest = ticks;
  for (let i = 7; i >= 0; i--) {
    body[cursor + i] = rest % 256;
    rest = Math.floor(rest / 256);
  }
  cursor += 8;
  body[cursor] = title.length;
  body.set(title, cursor + 1);
  const atom = new Uint8Array(4 + body.length);
  atom.set([0x63, 0x68, 0x70, 0x6c], 0);
  atom.set(body, 4);
  const chapters = chaptersFromBytes(atom);
  assert.equal(chapters[0].title, "Intro");
  assert.ok(Math.abs(chapters[0].start - 12.5) < 0.001);
});

test("subtitle language aliases", () => {
  assert.equal(langHit("eng", "en"), true);
  assert.equal(langHit("spa", "es"), true);
  assert.equal(langHit("eng", "es"), false);
});
