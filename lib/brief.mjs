// The City Brief chain: one Produck execute() run that discovers routes with
// produck.search and calls five different providers in sequence.

import { execute } from "./mcp.mjs";
import { pickRainWindow } from "./format.mjs";

// Countries whose currency we ask Frankfurter for. Anything missing falls back
// to USD, and the UI says so rather than pretending.
export const CURRENCY_BY_COUNTRY = {
  IN: "INR", US: "USD", GB: "GBP", DE: "EUR", FR: "EUR", ES: "EUR", IT: "EUR",
  NL: "EUR", PT: "EUR", IE: "EUR", AT: "EUR", BE: "EUR", FI: "EUR", GR: "EUR",
  AE: "AED", SG: "SGD", JP: "JPY", AU: "AUD", CA: "CAD", CH: "CHF", SE: "SEK",
  NO: "NOK", DK: "DKK", BR: "BRL", ZA: "ZAR", NG: "NGN", KE: "KES", ID: "IDR",
  MY: "MYR", TH: "THB", PH: "PHP", VN: "VND", PK: "PKR", BD: "BDT", LK: "LKR",
  NP: "NPR", CN: "CNY", KR: "KRW", TR: "TRY", SA: "SAR", QA: "QAR", IL: "ILS",
  MX: "MXN", AR: "ARS", CL: "CLP", CO: "COP", PL: "PLN", CZ: "CZK", HU: "HUF",
  RO: "RON", UA: "UAH", RU: "RUB", EG: "EGP", MA: "MAD", NZ: "NZD",
};

// NWS alert areas are state codes, and the geocoder gives state names.
const US_STATES = {
  Alabama: "AL", Alaska: "AK", Arizona: "AZ", Arkansas: "AR", California: "CA",
  Colorado: "CO", Connecticut: "CT", Delaware: "DE", Florida: "FL", Georgia: "GA",
  Hawaii: "HI", Idaho: "ID", Illinois: "IL", Indiana: "IN", Iowa: "IA",
  Kansas: "KS", Kentucky: "KY", Louisiana: "LA", Maine: "ME", Maryland: "MD",
  Massachusetts: "MA", Michigan: "MI", Minnesota: "MN", Mississippi: "MS",
  Missouri: "MO", Montana: "MT", Nebraska: "NE", Nevada: "NV",
  "New Hampshire": "NH", "New Jersey": "NJ", "New Mexico": "NM", "New York": "NY",
  "North Carolina": "NC", "North Dakota": "ND", Ohio: "OH", Oklahoma: "OK",
  Oregon: "OR", Pennsylvania: "PA", "Rhode Island": "RI", "South Carolina": "SC",
  "South Dakota": "SD", Tennessee: "TN", Texas: "TX", Utah: "UT", Vermont: "VT",
  Virginia: "VA", Washington: "WA", "West Virginia": "WV", Wisconsin: "WI",
  Wyoming: "WY", "District of Columbia": "DC",
};

function chainCode(city) {
  return `async () => {
  const trace = [];
  const record = (entry) => { trace.push(entry); return entry; };

  const find = async (label, query, provider, accept) => {
    const started = Date.now();
    try {
      const found = await produck.search(query, { provider, limit: 5 });
      const route = (found.candidates || []).find(accept || ((c) => c.auth_status === "public"));
      record({ name: label, kind: "search", provider, routeId: route ? route.routeId : null, ok: Boolean(route), ms: Date.now() - started });
      return route || null;
    } catch (error) {
      record({ name: label, kind: "search", provider, ok: false, ms: Date.now() - started, error: String((error && error.message) || error).slice(0, 200) });
      return null;
    }
  };

  const call = async (label, route, args) => {
    if (!route) {
      record({ name: label, kind: "execute", ok: false, skipped: true, error: "no route discovered" });
      return null;
    }
    const started = Date.now();
    try {
      const r = await produck.call({ route_id: route.routeId, ...args });
      const ok = r.status >= 200 && r.status < 300;
      record({ name: label, kind: "execute", provider: route.providerId, routeId: route.routeId, status: r.status, ok, ms: Date.now() - started });
      return ok ? r.body : null;
    } catch (error) {
      record({ name: label, kind: "execute", provider: route.providerId, routeId: route.routeId, ok: false, ms: Date.now() - started, error: String((error && error.message) || error).slice(0, 200) });
      return null;
    }
  };

  // 1. Geocode the place.
  const geoRoute = await find("Find a geocoder", "turn a city name into coordinates", "open-meteo-geocoding");
  const geo = await call("Resolve the place", geoRoute, { query: { name: ${JSON.stringify(city)}, count: "1" } });
  const place = geo && geo.results && geo.results[0];
  if (!place) return { ok: false, reason: "place not found", trace };

  // 2. Weather for those coordinates.
  const weatherRoute = await find("Find a forecast", "current weather and daily forecast for coordinates", "open-meteo");
  const weather = await call("Read the forecast", weatherRoute, {
    query: {
      latitude: String(place.latitude),
      longitude: String(place.longitude),
      current: "temperature_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m",
      hourly: "precipitation_probability",
      daily: "temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum",
      timezone: "auto",
      forecast_days: "1",
    },
  });

  // 3. Official alerts, only where the provider covers the country.
  const alertsRoute = await find("Find an alert feed", "active weather alerts for an area", "nws");
  let alerts = null;
  const alertArea = ${JSON.stringify(US_STATES)}[place.admin1];
  if (place.country_code === "US" && alertArea) {
    alerts = await call("Read active alerts", alertsRoute, { query: { area: alertArea, status: "actual" } });
  } else {
    record({ name: "Read active alerts", kind: "execute", provider: "nws", ok: true, skipped: true, note: "no public alert feed for this country" });
    alerts = { skipped: "no public alert feed for this country" };
  }

  // 4. One line about the place.
  const wikiRoute = await find("Find a reference", "short encyclopedia summary of a place", "wikipedia");
  const about = await call("Read the summary", wikiRoute, { path_params: { title: place.name } });

  // 5. What the local money is worth.
  const currency = ${JSON.stringify(CURRENCY_BY_COUNTRY)}[place.country_code] || "USD";
  const fxRoute = await find("Find an exchange rate", "exchange rate between two currencies", "frankfurter", (c) => c.auth_status === "public" && String(c.path).includes("/rate/"));
  let fx = null;
  if (currency === "USD") {
    record({ name: "Read the rate", kind: "execute", provider: "frankfurter", ok: true, skipped: true, note: "local currency is USD" });
    fx = { base: "USD", quote: "USD", rate: 1 };
  } else {
    fx = await call("Read the rate", fxRoute, { path_params: { base: "USD", quote: currency } });
  }

  return { ok: true, place, weather, alerts, about, fx, currency, trace };
}`;
}

/** Run the whole brief and return { brief, meta }. */
export async function runBrief(city) {
  const envelope = await execute(chainCode(city));
  const brief = envelope.result;
  if (brief && brief.ok) {
    // Computed here, not in the sandbox, so the tested helper is the real path.
    brief.rainWindow = pickRainWindow(brief.weather?.hourly, brief.weather?.current?.time);
  }
  return { brief, meta: { latency_ms: envelope.latency_ms, logs: envelope.logs } };
}
