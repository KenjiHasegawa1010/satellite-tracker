export const radians = degrees => degrees * Math.PI / 180;
export const degrees = radians => radians * 180 / Math.PI;
export const normalize = angle => ((angle % 360) + 360) % 360;
export function checksum(line) {
  if (!line || line.length !== 69 || !/\d$/.test(line)) return false;
  let sum = 0;
  for (const c of line.slice(0, 68)) sum += /\d/.test(c) ? Number(c) : c === '-' ? 1 : 0;
  return sum % 10 === Number(line[68]);
}
export function parseTle(text) {
  const lines = text.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  if (lines.length !== 2 && lines.length !== 3) throw new Error('TLE は 2 行、または衛星名を含む 3 行で入力してください。');
  const [a, b] = lines.slice(-2);
  if (!a.startsWith('1 ') || !b.startsWith('2 ') || a.slice(2, 7) !== b.slice(2, 7) || !checksum(a) || !checksum(b))
    throw new Error('TLE の行番号、衛星番号、チェックサムを確認してください。');
  return { name: lines.length === 3 ? lines[0].replace(/^0 /, '') : 'NORAD ' + a.slice(2, 7), tle1: a, tle2: b };
}
export function epochDate(line) {
  const year = Number(line.slice(18, 20)), day = Number(line.slice(20, 32));
  if (!Number.isFinite(year) || !Number.isFinite(day) || day < 1 || day >= 367) return null;
  return new Date(Date.UTC(year < 57 ? 2000 + year : 1900 + year, 0, 1) + (day - 1) * 86400000);
}
// Approximate solar position in the same inertial frame used for the shadow test.
export function sunPosition(date) {
  const n = date.getTime() / 86400000 + 2440587.5 - 2451545;
  const g = radians(normalize(357.528 + 0.9856003 * n));
  const lambda = radians(normalize(280.460 + 0.9856474 * n + 1.915 * Math.sin(g) + 0.020 * Math.sin(2*g)));
  const obliquity = radians(23.439 - 0.0000004 * n);
  const distance = (1.00014 - 0.01671 * Math.cos(g) - 0.00014 * Math.cos(2*g)) * 149597870.7;
  return { x: distance * Math.cos(lambda), y: distance * Math.cos(obliquity) * Math.sin(lambda), z: distance * Math.sin(obliquity) * Math.sin(lambda) };
}
export function inShadow(sat, sun) {
  const length = Math.hypot(sun.x, sun.y, sun.z);
  const unit = [sun.x / length, sun.y / length, sun.z / length];
  const p = sat.x * unit[0] + sat.y * unit[1] + sat.z * unit[2];
  return p < 0 && Math.hypot(sat.x - p * unit[0], sat.y - p * unit[1], sat.z - p * unit[2]) < 6378.137;
}
export function stateAt(api, record, observer, date) {
  const pv = api.propagate(record, date);
  if (!pv?.position || !pv.velocity) return null;
  const gmst = api.gstime(date);
  const ecf = api.eciToEcf(pv.position, gmst);
  const geo = api.eciToGeodetic(pv.position, gmst);
  const obs = { latitude: radians(observer.lat), longitude: radians(observer.lng), height: observer.alt };
  const look = api.ecfToLookAngles(obs, ecf);
  const sun = sunPosition(date);
  const sunLook = api.ecfToLookAngles(obs, api.eciToEcf(sun, gmst));
  const elevation = degrees(look.elevation), sunElevation = degrees(sunLook.elevation);
  const shadow = inShadow(pv.position, sun);
  return { lat: degrees(geo.latitude), lng: normalize(degrees(geo.longitude) + 180) - 180,
    altitude: geo.height, speed: Math.hypot(pv.velocity.x, pv.velocity.y, pv.velocity.z),
    elevation, azimuth: normalize(degrees(look.azimuth)), range: look.rangeSat, sunElevation, shadow,
    visible: elevation >= 10 && sunElevation <= -6 && !shadow };
}
export function forecast(getState, start, hours = 24) {
  const passes = [];
  let pass = null;
  const step = 30000, end = start.getTime() + hours * 3600000;
  for (let t = start.getTime(); t <= end; t += step) {
    const s = getState(new Date(t));
    if (s && s.elevation >= 10) {
      if (!pass) pass = { start: t, max: s.elevation, visible: false };
      pass.max = Math.max(pass.max, s.elevation);
      pass.visible ||= s.visible;
    } else if (pass) {
      passes.push({ ...pass, duration: Math.round((t - pass.start) / 60000), ongoing: pass.start === start.getTime() });
      pass = null;
      if (passes.length === 5) break;
    }
  }
  if (pass && passes.length < 5) passes.push({ ...pass, duration: Math.round((end - pass.start) / 60000), ongoing: pass.start === start.getTime() });
  return passes;
}
