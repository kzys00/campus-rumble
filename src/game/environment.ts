import { SkyEnvironment } from '../types/game';
import {
  computeDynamicSkyGradient,
  getSeasonFromMonth,
  getTimeOfDayFromHour,
} from './rules';

export function getFallbackSkyEnvironment(): SkyEnvironment {
  const now = new Date();
  const season = getSeasonFromMonth(now.getMonth() + 1, true);
  const timeOfDay = getTimeOfDayFromHour(now.getHours());
  return computeDynamicSkyGradient({
    season,
    timeOfDay,
    weather: 'clear',
    regionLabel: 'ローカル時刻',
    source: 'fallback',
  });
}

function mapOwmWeather(main: string): SkyEnvironment['weather'] {
  const key = main.toLowerCase();
  if (key.includes('rain') || key.includes('drizzle') || key.includes('thunder')) return 'rain';
  if (key.includes('snow')) return 'snow';
  if (key.includes('cloud')) return 'clouds';
  if (key.includes('mist') || key.includes('fog') || key.includes('haze')) return 'mist';
  return 'clear';
}

/**
 * Fetches rough region (GeoIP + timezone/hostname hint) and optional OpenWeatherMap weather.
 * Never throws or blocks the UI; falls back cleanly to local season & hour.
 */
export async function fetchDynamicSkyEnvironment(): Promise<SkyEnvironment> {
  const fallback = getFallbackSkyEnvironment();
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3200);

    // Try lightweight GeoIP lookup for rough region + hemisphere
    const geoRes = await fetch('https://ipapi.co/json/', { signal: controller.signal }).catch(() => null);
    window.clearTimeout(timer);

    if (!geoRes || !geoRes.ok) {
      return fallback;
    }

    const geo = (await geoRes.json()) as {
      city?: string;
      region?: string;
      country_name?: string;
      latitude?: number;
      longitude?: number;
      org?: string;
    };

    const now = new Date();
    const lat = typeof geo.latitude === 'number' ? geo.latitude : 35.68;
    const lon = typeof geo.longitude === 'number' ? geo.longitude : 139.76;
    const season = getSeasonFromMonth(now.getMonth() + 1, lat >= 0);
    const timeOfDay = getTimeOfDayFromHour(now.getHours());
    const regionParts = [geo.region || geo.city, geo.country_name].filter(
      (v, i, arr): v is string => !!v && arr.indexOf(v) === i
    );
    const regionLabel = regionParts.join(' · ') || '現在地周辺';

    let weather: SkyEnvironment['weather'] = 'clear';
    let source: 'live' | 'fallback' = 'live';

    // Optional OpenWeatherMap key provided via Vite env (never hardcoded)
    const owmKey = import.meta.env.VITE_OPENWEATHER_API_KEY as string | undefined;
    if (owmKey && owmKey.trim()) {
      const wCtrl = new AbortController();
      const wTimer = window.setTimeout(() => wCtrl.abort(), 3000);
      const wRes = await fetch(
        `https://api.openweathermap.org/data/2.5/weather?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&appid=${encodeURIComponent(owmKey)}&lang=ja`,
        { signal: wCtrl.signal }
      ).catch(() => null);
      window.clearTimeout(wTimer);
      if (wRes && wRes.ok) {
        const wData = (await wRes.json()) as { weather?: Array<{ main?: string }> };
        weather = mapOwmWeather(wData.weather?.[0]?.main ?? 'clear');
      }
    } else {
      source = 'fallback';
    }

    return computeDynamicSkyGradient({ season, timeOfDay, weather, regionLabel, source });
  } catch {
    return fallback;
  }
}
