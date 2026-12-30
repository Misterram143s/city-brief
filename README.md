# City Brief

Type a city, get one screen: the temperature now, today's range, the wettest hour still ahead, any official alerts, what the local money is worth, and one line about the place. Every number comes from a live API, and the route it took is on the screen.

Built for **Quackathon** (Dec 30 - Jan 1, 2026).

## Why it is a Produck entry

The brief is to build something that discovers and chains external APIs through Produck's hosted MCP router. City Brief does exactly that, at runtime, with no hardcoded URLs:

- `produck.search(...)` finds a route for each capability, so the app asks for "a geocoder", "a forecast", "an alert feed", "a reference", "an exchange rate" rather than calling fixed endpoints.
- `produck.call({ route_id, ... })` runs each route, and the arguments for later calls come out of earlier responses: the coordinates from the geocoder feed the forecast, the country code picks the currency, the state name picks the alert area.
- Five providers in one run: **Open-Meteo Geocoding**, **Open-Meteo Forecast**, **US National Weather Service** (alerts), **Wikipedia**, **Frankfurter** (FX).
- The trace panel shows all ten steps with the route id, the HTTP status, the latency, and every skip. A judge can watch it fail gracefully rather than take a promise for it.

## Run it

```sh
# a Produck API key from https://agentic.tryproduck.com/quickstart
export PRODUCK_API_KEY=pk_live_...
# or put the key in a file and point at it:
#   export PRODUCK_KEY_FILE=/path/to/key

npm install
npm start          # http://127.0.0.1:8787
npm test           # 5 tests, no network
```

The key is read only on the server. The browser never sees it: it calls `POST /api/brief { city }` and gets back the finished brief.

## Design decisions worth knowing

- **Skips are shown, not hidden.** The public alert feed is US only, so for a non-US city the card says "Not covered" and the trace marks the step `skipped`. The alternative, inventing a "no alerts" answer for a country the provider does not serve, would be a lie on screen.
- **The wettest hour is in the future.** The forecast returns local timestamps with no offset, so the rain window is chosen from hours at or after the city's own "now", never a past hour. That logic lives in `lib/format.mjs` and is unit tested.
- **One execute() run per brief.** The whole chain is a single sandboxed script, so the trace is one coherent story rather than five unrelated requests.
- **Five minute cache.** Typing the same city twice does not hammer the providers.
- **Failure is a state, not a crash.** Each step records `ok`, `status`, `ms` and any error; a failed step returns `null` and the UI says "Unavailable" for that card only.

## Files

| Path | What it is |
| --- | --- |
| `server.mjs` | Static server plus `POST /api/brief`, input cleaning, cache, error mapping. |
| `lib/mcp.mjs` | Minimal MCP client for `https://agentic.tryproduck.com/mcp` (JSON-RPC over HTTP, SSE-tolerant). |
| `lib/brief.mjs` | Builds and runs the chain: five `produck.search` + five `produck.call` steps. |
| `lib/format.mjs` | Pure helpers: weather codes, city cleaning, rain window, trace summary. |
| `public/` | The UI: input, five cards, the route trace. |
| `test/` | Unit tests for the helpers and the currency map. |

## What it does not do

- No accounts, no sign-in, no stored searches.
- No alert coverage outside the US, because the only public alert provider in the router is the NWS.
- No forecast beyond today; the card is deliberately one day, not a week.

## Licence

MIT.
