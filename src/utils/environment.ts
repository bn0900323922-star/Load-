import { WeatherSnapshot } from '../types';

export interface LocalTimeContext {
  timeText: string;
  dateText: string;
  hour: number;
  periodLabel: string;
  summary: string;
}

export function getLocalTimeContext(now = new Date()): LocalTimeContext {
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const weeks = ['日', '一', '二', '三', '四', '五', '六'];
  const weekday = `星期${weeks[now.getDay()]}`;
  const hour = now.getHours();

  let periodLabel = '白天';
  if (hour >= 0 && hour < 5) periodLabel = '凌晨深夜';
  else if (hour >= 5 && hour < 8) periodLabel = '清晨';
  else if (hour >= 8 && hour < 11) periodLabel = '上午';
  else if (hour >= 11 && hour < 14) periodLabel = '中午';
  else if (hour >= 14 && hour < 17) periodLabel = '下午';
  else if (hour >= 17 && hour < 19) periodLabel = '傍晚';
  else periodLabel = '夜晚';

  const timeText = `${hh}:${mm}`;
  const dateText = `${now.getMonth() + 1}月${now.getDate()}日 ${weekday}`;

  return {
    timeText,
    dateText,
    hour,
    periodLabel,
    summary: `现在用户那边的真实时间是 ${dateText} ${timeText}（${periodLabel}）`,
  };
}

function mapWmoWeatherCode(code: number): { text: string; isRainy: boolean } {
  if (code === 0) return { text: '晴朗', isRainy: false };
  if (code <= 2) return { text: '晴间多云', isRainy: false };
  if (code === 3) return { text: '阴天多云', isRainy: false };
  if (code === 45 || code === 48) return { text: '有薄雾', isRainy: false };
  if (code >= 51 && code <= 57) return { text: '飘着细毛雨', isRainy: true };
  if (code >= 61 && code <= 65) return { text: '正在下雨', isRainy: true };
  if (code >= 66 && code <= 67) return { text: '雨夹冷风', isRainy: true };
  if (code >= 71 && code <= 77) return { text: '下雪', isRainy: false };
  if (code >= 80 && code <= 82) return { text: '阵雨', isRainy: true };
  if (code >= 85 && code <= 86) return { text: '阵雪', isRainy: false };
  if (code >= 95) return { text: '雷阵雨', isRainy: true };
  return { text: '微风多云', isRainy: false };
}

function getFallbackWeatherByTime(): WeatherSnapshot {
  const hour = new Date().getHours();
  const isDay = hour >= 6 && hour < 19;
  return {
    tempC: isDay ? 22 : 17,
    conditionText: isDay ? '微风多云' : '微凉夜色',
    isRainy: false,
    isCold: !isDay,
    isDay,
    source: 'fallback',
    fetchedAt: Date.now(),
  };
}

export async function fetchUserLocalWeather(
  cached?: WeatherSnapshot
): Promise<WeatherSnapshot> {
  // Reuse cache if fresher than 25 minutes and from GPS
  if (cached && cached.source === 'gps' && Date.now() - cached.fetchedAt < 25 * 60 * 1000) {
    return cached;
  }

  const fallback = cached || getFallbackWeatherByTime();

  const getPosition = (): Promise<{ lat: number; lon: number } | null> =>
    new Promise((resolve) => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        resolve(null);
        return;
      }
      let settled = false;
      const timer = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          resolve(null);
        }
      }, 5500);

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude });
        },
        () => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve(null);
        },
        { maximumAge: 15 * 60 * 1000, timeout: 5000 }
      );
    });

  try {
    const coords = await getPosition();
    if (!coords) return fallback;

    const url = `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat.toFixed(
      4
    )}&longitude=${coords.lon.toFixed(
      4
    )}&current=temperature_2m,weather_code,is_day&timezone=auto`;

    const res = await fetch(url);
    if (!res.ok) return fallback;
    const data = await res.json();
    const cur = data?.current;
    if (!cur || typeof cur.temperature_2m !== 'number') return fallback;

    const tempC = Math.round(cur.temperature_2m);
    const mapped = mapWmoWeatherCode(Number(cur.weather_code ?? 0));
    return {
      tempC,
      conditionText: mapped.text,
      isRainy: mapped.isRainy,
      isCold: tempC <= 16,
      isDay: cur.is_day === 1,
      source: 'gps',
      fetchedAt: Date.now(),
    };
  } catch {
    return fallback;
  }
}

export function formatEnvironmentContextForPrompt(weather?: WeatherSnapshot): string {
  const clock = getLocalTimeContext();
  const w = weather || getFallbackWeatherByTime();
  const weatherDesc =
    w.source === 'gps'
      ? `当地实时天气：${w.conditionText}，气温约 ${w.tempC}°C`
      : `当前时段体感参考：${w.conditionText}，约 ${w.tempC}°C`;
  return `【现实时间与天气感知】${clock.summary}；${weatherDesc}。请在自然关心时顺口贴合当前时间段（如深夜劝睡、早安午安）与天气温度（如下雨提醒带伞、天冷买热饮或暖物），不要生硬播报气象台数据。`;
}
