import test from "node:test";
import assert from "node:assert/strict";
import { describeWeather, cleanCity, pickRainWindow, summariseTrace } from "../lib/format.mjs";
import { CURRENCY_BY_COUNTRY } from "../lib/brief.mjs";

test("describeWeather maps known codes and shrugs at unknown ones", () => {
  assert.equal(describeWeather(0), "clear sky");
  assert.equal(describeWeather(95), "thunderstorm");
  assert.equal(describeWeather(999), "unknown sky");
});

test("cleanCity trims, collapses whitespace, strips control characters", () => {
  assert.equal(cleanCity("  New   York \n"), "New York");
  assert.equal(cleanCity("Hydera\u0000bad"), "Hyderabad");
  assert.equal(cleanCity("x".repeat(200)).length, 80);
  assert.equal(cleanCity(null), "");
});

test("pickRainWindow ignores hours that already passed", () => {
  const hourly = {
    time: ["2026-12-30T10:00", "2026-12-30T22:00", "2026-12-30T23:00"],
    precipitation_probability: [90, 20, 40],
  };
  assert.deepEqual(pickRainWindow(hourly, "2026-12-30T21:00"), { probability: 40, time: "2026-12-30T23:00" });
  assert.deepEqual(pickRainWindow(hourly, "2026-12-30T09:00"), { probability: 90, time: "2026-12-30T10:00" });
  assert.equal(pickRainWindow({ time: ["2026-12-30T01:00"], precipitation_probability: [5] }, "2026-12-30T05:00"), null);
  assert.equal(pickRainWindow(null, "2026-12-30T05:00"), null);
});

test("summariseTrace counts providers, failures and skips", () => {
  const trace = [
    { kind: "search", provider: "open-meteo", ok: true },
    { kind: "execute", provider: "open-meteo", ok: true },
    { kind: "execute", provider: "nws", ok: true, skipped: true },
    { kind: "execute", provider: "wikipedia", ok: false },
  ];
  const summary = summariseTrace(trace);
  assert.equal(summary.steps, 4);
  assert.equal(summary.providers, 3);
  assert.equal(summary.failures, 1);
  assert.equal(summary.skips, 1);
});

test("every currency in the map is a three letter code", () => {
  for (const [country, currency] of Object.entries(CURRENCY_BY_COUNTRY)) {
    assert.match(country, /^[A-Z]{2}$/);
    assert.match(currency, /^[A-Z]{3}$/);
  }
});
