const els = {
  form: document.getElementById("form"),
  city: document.getElementById("city"),
  go: document.getElementById("go"),
  chips: document.getElementById("chips"),
  status: document.getElementById("status"),
  result: document.getElementById("result"),
  placeName: document.getElementById("place-name"),
  placeMeta: document.getElementById("place-meta"),
  temp: document.getElementById("temp"),
  feels: document.getElementById("feels"),
  wind: document.getElementById("wind"),
  range: document.getElementById("range"),
  rain: document.getElementById("rain"),
  rainWindow: document.getElementById("rain-window"),
  alertCount: document.getElementById("alert-count"),
  alertDetail: document.getElementById("alert-detail"),
  fx: document.getElementById("fx"),
  fxDetail: document.getElementById("fx-detail"),
  about: document.getElementById("about"),
  trace: document.getElementById("trace"),
  traceSummary: document.getElementById("trace-summary"),
};

const WEATHER_CODES = {
  0: "clear sky", 1: "mainly clear", 2: "partly cloudy", 3: "overcast",
  45: "fog", 48: "freezing fog", 51: "light drizzle", 53: "drizzle",
  55: "heavy drizzle", 61: "light rain", 63: "rain", 65: "heavy rain",
  71: "light snow", 73: "snow", 75: "heavy snow", 80: "rain showers",
  81: "rain showers", 82: "violent rain showers", 95: "thunderstorm",
  96: "thunderstorm with hail", 99: "thunderstorm with heavy hail",
};

function setStatus(text, kind = "") {
  els.status.textContent = text;
  els.status.className = `status ${kind}`;
}

function hourLabel(iso) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function render(data) {
  const { brief, meta } = data;
  const place = brief.place || {};
  const current = brief.weather?.current || {};
  const daily = brief.weather?.daily || {};

  els.placeName.textContent = [place.name, place.admin1].filter(Boolean).join(", ");
  els.placeMeta.textContent = [place.country, place.timezone].filter(Boolean).join(" · ");

  els.temp.textContent = current.temperature_2m != null ? Math.round(current.temperature_2m) : "-";
  els.feels.textContent =
    current.apparent_temperature != null ? `Feels like ${Math.round(current.apparent_temperature)}°C` : "";
  els.wind.textContent = [
    WEATHER_CODES[current.weather_code] ?? "",
    current.wind_speed_10m != null ? `${Math.round(current.wind_speed_10m)} km/h wind` : "",
  ]
    .filter(Boolean)
    .join(" · ");

  const max = daily.temperature_2m_max?.[0];
  const min = daily.temperature_2m_min?.[0];
  els.range.textContent = max != null && min != null ? `${Math.round(max)}° / ${Math.round(min)}°` : "-";
  const rainChance = daily.precipitation_probability_max?.[0];
  els.rain.textContent = rainChance != null ? `${rainChance}% chance of rain today` : "";
  els.rainWindow.textContent = brief.rainWindow
    ? `Wettest hour around ${hourLabel(brief.rainWindow.time)} (${brief.rainWindow.probability}%)`
    : "";

  const features = brief.alerts?.features;
  if (Array.isArray(features)) {
    els.alertCount.textContent = features.length === 0 ? "None active" : `${features.length} active`;
    const first = features[0]?.properties;
    els.alertDetail.textContent = first
      ? `${first.event}${first.areaDesc ? ` · ${String(first.areaDesc).split(";")[0]}` : ""}`
      : "Nothing posted for this state.";
  } else if (brief.alerts?.skipped) {
    els.alertCount.textContent = "Not covered";
    els.alertDetail.textContent = "The public alert feed is US only, so this is skipped rather than guessed.";
  } else {
    els.alertCount.textContent = "Unavailable";
    els.alertDetail.textContent = "The alert provider did not answer this time.";
  }

  if (brief.fx?.rate != null) {
    els.fx.textContent = `1 USD = ${brief.fx.rate} ${brief.fx.quote}`;
    els.fxDetail.textContent = brief.fx.note
      ? brief.fx.note
      : `Reference rate for ${brief.fx.date || "today"}, not a bank rate.`;
  } else {
    els.fx.textContent = "Unavailable";
    els.fxDetail.textContent = "";
  }

  els.about.textContent = brief.about?.extract || "No summary came back for this place.";

  const steps = brief.trace || [];
  els.trace.innerHTML = "";
  for (const step of steps) {
    const li = document.createElement("li");
    li.className = `step ${step.ok ? "ok" : "bad"}${step.skipped ? " skipped" : ""}`;
    const kind = document.createElement("span");
    kind.className = "kind";
    kind.textContent = step.kind;
    const name = document.createElement("span");
    name.className = "name";
    name.textContent = step.name;
    const provider = document.createElement("span");
    provider.className = "provider";
    provider.textContent = step.provider || "-";
    const route = document.createElement("code");
    route.className = "route";
    route.textContent = step.routeId || step.note || step.error || "";
    const ms = document.createElement("span");
    ms.className = "ms";
    ms.textContent = step.skipped ? "skipped" : step.ok ? `${step.ms} ms` : "failed";
    li.append(kind, name, provider, route, ms);
    els.trace.append(li);
  }

  const providers = [...new Set(steps.map((s) => s.provider).filter(Boolean))];
  els.traceSummary.textContent = `${steps.length} steps · ${providers.length} providers · ${meta.latency_ms} ms end to end`;

  els.result.hidden = false;
}

async function ask(city) {
  const value = city.trim();
  if (value.length < 2) {
    setStatus("Give me a city or town name.", "bad");
    return;
  }
  els.go.disabled = true;
  setStatus(`Chaining five APIs for ${value}...`);
  try {
    const res = await fetch("/api/brief", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ city: value }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      setStatus(data.error || "That did not work. Try another place.", "bad");
      els.result.hidden = true;
      return;
    }
    render(data);
    setStatus(data.cached ? "Served from the last five minutes." : "");
  } catch (error) {
    setStatus(`Network problem: ${error.message}`, "bad");
  } finally {
    els.go.disabled = false;
  }
}

els.form.addEventListener("submit", (event) => {
  event.preventDefault();
  ask(els.city.value);
});

els.chips.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-city]");
  if (!button) return;
  els.city.value = button.dataset.city;
  ask(button.dataset.city);
});

els.city.focus();
