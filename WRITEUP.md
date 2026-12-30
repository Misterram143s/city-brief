# City Brief - Quackathon submission write-up

**Public repo:** https://github.com/Misterram143s/city-brief
**Demo video:** under 3 minutes, recorded from the running app.
**Live app:** runs locally with `npm start` (it needs a server-side Produck key, so there is no public deploy).

## What it does

Type a city. You get one screen: the temperature right now and how it feels, today's high and low, the wettest hour still ahead, any active official weather alerts, what one US dollar is worth in the local currency, and one line about the place.

Every value on that screen comes from a different public API, discovered and called at runtime through Produck's hosted MCP router.

## How it uses Produck (the part that matters)

One brief is one sandboxed `execute()` run. Inside it, the app never calls a fixed URL:

1. `produck.search("turn a city name into coordinates", { provider: "open-meteo-geocoding" })` finds the geocoding route, then `produck.call` resolves the place.
2. The latitude and longitude from that response are passed into a second `produck.search` for a forecast route, then `produck.call` reads the weather.
3. The country code decides whether the alert feed applies; the state name is mapped to the alert area code and passed to the NWS route.
4. The city name is passed into the Wikipedia summary route.
5. The country code picks a currency, and the rate route is called with it.

Five providers in one run: Open-Meteo Geocoding, Open-Meteo Forecast, US National Weather Service, Wikipedia, Frankfurter. Ten traced steps, each with its route id, provider, HTTP status and latency.

That is the "multi-service workflow" the judges ask for, with the arguments of later calls coming out of the responses of earlier ones rather than from constants.

## Reliability, visibly

- Every step records `ok`, `status`, `ms` and any error. A failed step returns null and the card for it says "Unavailable"; the rest of the brief still renders.
- Skips are shown, not hidden. The only public alert provider in the router is the US NWS, so for a non-US city the card says "Not covered" and the trace marks the step skipped. Guessing "no alerts" for a country the provider does not serve would be a lie on screen.
- The rain window is chosen from hours at or after the city's own current time, never a past hour. The forecast returns local timestamps without an offset, so this is done deliberately and unit tested.
- Input is cleaned server-side, capped at 80 characters, and cached for five minutes so repeated lookups do not hammer the providers.
- The Produck key lives only on the server. The browser posts a city name and receives a finished brief.

## Stack

Node 22, no framework, no build step. `server.mjs` serves the page and one endpoint; `lib/mcp.mjs` is a small JSON-RPC client for the MCP endpoint (SSE-tolerant, since the router streams); `lib/brief.mjs` builds the chain; `lib/format.mjs` holds the pure helpers. Five unit tests run with `node --test` and touch no network.

## Honest limits

- Alert coverage is US only, because that is the only public alert provider in the router.
- The brief is one day, not a week, on purpose.
- No public deploy: the app needs a server-side key, and I would not put a key in a static site.
- The FX number is a reference rate, not a bank rate, and the card says so.
