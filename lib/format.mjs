// Small pure helpers, kept out of the chain so they can be tested directly.

const WEATHER_CODES = {
  0: "clear sky", 1: "mainly clear", 2: "partly cloudy", 3: "overcast",
  45: "fog", 48: "freezing fog", 51: "light drizzle", 53: "drizzle",
  55: "heavy drizzle", 61: "light rain", 63: "rain", 65: "heavy rain",
  71: "light snow", 73: "snow", 75: "heavy snow", 80: "rain showers",
  81: "rain showers", 82: "violent rain showers", 95: "thunderstorm",
  96: "thunderstorm with hail", 99: "thunderstorm with heavy hail",
};

export function describeWeather(code) {
  return WEATHER_CODES[code] ?? "unknown sky";
}

export function cleanCity(raw) {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

/** Wettest hour at or after `nowLocal`; null when nothing is left in the window. */
export function pickRainWindow(hourly, nowLocal) {
  if (!hourly || !Array.isArray(hourly.time) || !Array.isArray(hourly.precipitation_probability)) {
    return null;
  }
  let best = null;
  hourly.precipitation_probability.forEach((probability, i) => {
    if (typeof probability !== "number") return;
    const time = hourly.time[i];
    if (nowLocal && time < nowLocal) return;
    if (!best || probability > best.probability) best = { probability, time };
  });
  return best;
}

export function summariseTrace(trace = []) {
  const steps = trace.length;
  const providers = new Set(trace.map((step) => step.provider).filter(Boolean));
  const failures = trace.filter((step) => !step.ok).length;
  const skips = trace.filter((step) => step.skipped).length;
  return { steps, providers: providers.size, failures, skips, providerList: [...providers] };
}
