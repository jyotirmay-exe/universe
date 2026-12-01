const WMO = {
  0: ['Clear sky', '☀️'], 1: ['Mainly clear', '🌤️'], 2: ['Partly cloudy', '⛅'], 3: ['Overcast', '☁️'],
  45: ['Foggy', '🌫️'], 48: ['Foggy', '🌫️'], 51: ['Light drizzle', '🌦️'], 53: ['Drizzle', '🌦️'], 55: ['Heavy drizzle', '🌧️'],
  56: ['Freezing drizzle', '🌧️'], 57: ['Freezing drizzle', '🌧️'], 61: ['Light rain', '🌧️'], 63: ['Rain', '🌧️'], 65: ['Heavy rain', '🌧️'],
  66: ['Freezing rain', '🌧️'], 67: ['Freezing rain', '🌧️'], 71: ['Light snow', '🌨️'], 73: ['Snow', '🌨️'], 75: ['Heavy snow', '❄️'],
  77: ['Snow grains', '🌨️'], 80: ['Rain showers', '🌦️'], 81: ['Rain showers', '🌧️'], 82: ['Violent showers', '⛈️'],
  85: ['Snow showers', '🌨️'], 86: ['Snow showers', '❄️'], 95: ['Thunderstorm', '⛈️'], 96: ['Thunderstorm with hail', '⛈️'], 99: ['Thunderstorm with hail', '⛈️'],
};

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

async function getJson(url) {
  let res;
  try { res = await fetch(url, { signal: AbortSignal.timeout(10000) }); }
  catch { throw new HttpError(502, 'Could not reach the weather service. Check your internet connection and try again.'); }
  if (!res.ok) throw new HttpError(502, `Weather service returned an error (${res.status}). Please try again shortly.`);
  return res.json();
}

export async function searchCity(name) {
  if (!name || !name.trim()) throw new HttpError(400, 'Please enter a city name.');
  const data = await getJson(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name.trim())}&count=1&language=en&format=json`);
  const r = data.results?.[0];
  if (!r) throw new HttpError(404, `We couldn't find a city called “${name.trim()}”. Check the spelling and try again.`);
  return { city: r.name, region: r.admin1 || '', country: r.country || '', latitude: r.latitude, longitude: r.longitude };
}

const cache = new Map();
export async function fetchWeather(lat, lon) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) throw new HttpError(400, 'Invalid location.');
  const key = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < 5 * 60 * 1000) return hit.v;
  const u = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}`
    + '&current=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,wind_speed_10m,is_day'
    + '&hourly=precipitation_probability&forecast_days=1&timezone=auto';
  const d = await getJson(u);
  const c = d.current;
  if (!c) throw new HttpError(502, 'Weather data was unavailable for this location.');
  const hourKey = c.time.slice(0, 13);
  let idx = d.hourly.time.findIndex((t) => t.startsWith(hourKey));
  if (idx < 0) idx = 0;
  const [condition, icon] = WMO[c.weather_code] || ['Unknown', '🌡️'];
  const v = {
    temperature: c.temperature_2m, feelsLike: c.apparent_temperature, humidity: c.relative_humidity_2m,
    precipitation: c.precipitation, rainProbability: d.hourly.precipitation_probability?.[idx] ?? 0,
    windSpeed: c.wind_speed_10m, condition, icon, isDay: !!c.is_day, weatherCode: c.weather_code,
    units: { temperature: d.current_units.temperature_2m, wind: d.current_units.wind_speed_10m },
    observedAt: c.time, timezone: d.timezone,
  };
  cache.set(key, { t: Date.now(), v });
  return v;
}
