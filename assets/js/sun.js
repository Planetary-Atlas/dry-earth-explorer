// 太阳直射点计算：基于 NOAA 太阳位置近似公式，精度足够用于昼夜可视化。
const DEG = Math.PI / 180;

function normalizeLon(lon) {
  return ((((lon + 180) % 360) + 360) % 360) - 180;
}

export function subsolarPoint(date = new Date()) {
  const yearStart = Date.UTC(date.getUTCFullYear(), 0, 0);
  const dayOfYear = Math.floor((date.getTime() - yearStart) / 86400000);
  const utcHours =
    date.getUTCHours() +
    date.getUTCMinutes() / 60 +
    date.getUTCSeconds() / 3600;

  const gamma = (2 * Math.PI / 365) * (dayOfYear - 1 + (utcHours - 12) / 24);

  const declination =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma);

  const equationOfTimeMinutes =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma));

  // 地方太阳时 12:00 对应的经度。
  const longitude = normalizeLon(
    15 * (12 - utcHours - equationOfTimeMinutes / 60)
  );

  return {
    latitude: declination / DEG,
    longitude,
    equationOfTimeMinutes,
    date: new Date(date)
  };
}

// 与 Three.js SphereGeometry 的经纬度 UV 对齐的单位方向向量。
export function lonLatToVector3(lon, lat, radius = 1) {
  const lambda = lon * DEG;
  const phi = lat * DEG;
  const cosPhi = Math.cos(phi);
  return {
    x: radius * cosPhi * Math.cos(lambda),
    y: radius * Math.sin(phi),
    z: -radius * cosPhi * Math.sin(lambda)
  };
}

export function formatUtc(date = new Date()) {
  const pad = n => String(n).padStart(2, '0');
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())} UTC`;
}
