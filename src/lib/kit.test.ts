import assert from "node:assert/strict";
import test from "node:test";
import { audioRole, highestRated, parseM3u, pickAudioIndex, qualityBonus, readSkip, skipSpan, stillWatchingDue } from "./kit.ts";

test("parseM3u keeps named https channels", () => {
  const rows = parseM3u("#EXTM3U\n#EXTINF:-1,News\nhttps://example.com/a.m3u8\n#EXTINF:-1,Skip\nnot-a-url\n");
  assert.equal(rows.length, 1);
  assert.equal(rows[0]?.name, "News");
});

test("quality bias prefers the chosen size", () => {
  assert.ok(qualityBonus("2160p", "2160") > qualityBonus("720p", "2160"));
  assert.ok(qualityBonus("720p", "small") > qualityBonus("4k", "small"));
  assert.equal(qualityBonus("1080p", "auto"), 0);
});

test("audio roles and skip spans", () => {
  assert.equal(audioRole("English AD"), "ad");
  assert.equal(audioRole("Director commentary"), "commentary");
  assert.equal(pickAudioIndex(["English", "English AD"], true, false), 1);
  assert.equal(pickAudioIndex(["Director commentary", "English"], false, true), 1);
  assert.deepEqual(skipSpan({ start_ms: 1000, end_ms: 4000 }), { start: 1, end: 4 });
  assert.equal(skipSpan({ start_sec: 5, end_sec: 2 }), null);
  assert.deepEqual(readSkip({ segments: { intro: { start_ms: 229500, end_ms: 246500 }, outro: null } }).intro, { start: 229.5, end: 246.5 });
});

test("highest rating and still watching", () => {
  assert.equal(highestRated([{ rating: "7.1" }, { rating: "9" }, { rating: "nope" }]), 9);
  assert.equal(stillWatchingDue(20 * 60 * 1000, true), true);
  assert.equal(stillWatchingDue(20 * 60 * 1000, false), false);
});
