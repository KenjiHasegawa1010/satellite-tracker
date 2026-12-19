import { stateAt, parseTle, epochDate, forecast } from './astro.js';
const $ = id => document.getElementById(id);
const tokyo = { lat: 35.6895, lng: 139.6917, alt: 0 };
let observer = { ...tokyo }, record = null, map = null, marker = null, station = null, track = null;
let requestId = 0, controller = null, lastForecast = 0, following = false;
const cache = new Map();
const dateFormat = new Intl.DateTimeFormat('ja-JP', { dateStyle:'short', timeStyle:'medium' });
const show = (id, value) => { $(id).textContent = value; };
function notice(message, error = false) {
  show('notice', message); $('notice').dataset.state = error ? 'error' : 'ok';
}
function initializeMap() {
  if (!window.L) { $('map').textContent = '地図ライブラリを読み込めませんでした。ネットワークを確認してください。'; return; }
  $('map').replaceChildren();
  map = L.map('map').setView([30, 135], 3);
  L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>', maxZoom:19
  }).addTo(map);
  station = L.circleMarker([observer.lat, observer.lng], { radius:7, color:'#ffbf69', fillOpacity:1 }).addTo(map).bindPopup('観測地点');
}
function install(tle, source) {
  const next = satellite.twoline2satrec(tle.tle1, tle.tle2);
  if (next.error) throw new Error('軌道要素を計算できません。');
  record = next;
  show('source', source); show('epoch', epochDate(tle.tle1) ? dateFormat.format(epochDate(tle.tle1)) : '不明');
  show('loaded', dateFormat.format(new Date()));
  lastForecast = 0;
  if (track) { track.remove(); track = null; }
  if (marker) { marker.remove(); marker = null; }
  tick();
}
async function refresh(force = false) {
  const id = $('satellite').value, token = ++requestId;
  controller?.abort();
  record = null; lastForecast = 0;
  if (marker) { marker.remove(); marker = null; }
  if (track) { track.remove(); track = null; }
  for (const key of ['elevation','azimuth','altitude','range','velocity','sun','light','position','source','epoch','loaded']) show(key,'—');
  show('vis-title','計算待ち'); show('vis-note','軌道データを取得すると表示します。');
  $('visibility').dataset.visible = 'false';
  $('passes').innerHTML = '<tr><td colspan="4">計算待ち</td></tr>';
  if (!window.satellite) { notice('軌道ライブラリを読み込めませんでした。ネットワークを確認して再読み込みしてください。', true); return; }
  if (!force && cache.has(id) && Date.now() - cache.get(id).time < 3600000) {
    try { install(cache.get(id).tle, 'セッションキャッシュ'); notice('キャッシュを表示しています。'); return; } catch { cache.delete(id); }
  }
  notice('CelesTrak から軌道データを取得しています…');
  controller = new AbortController();
  const current = controller, timeout = setTimeout(() => current.abort(), 10000);
  try {
    const response = await fetch('https://celestrak.org/NORAD/elements/gp.php?CATNR=' + encodeURIComponent(id) + '&FORMAT=TLE', { signal:current.signal, cache:'no-store' });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const tle = parseTle(await response.text());
    if (tle.tle1.slice(2,7) !== id) throw new Error('衛星番号が一致しません。');
    if (token !== requestId) return;
    install(tle, 'CelesTrak'); cache.set(id, { tle, time:Date.now() });
    notice('軌道データを更新しました。');
  } catch (error) {
    if (token !== requestId) return;
    if (cache.has(id)) {
      try { install(cache.get(id).tle, '以前のキャッシュ'); notice('取得に失敗したため以前のキャッシュを表示しています。', true); return; } catch { cache.delete(id); }
    }
    notice('取得できませんでした。再試行するか、軌道データ欄から TLE を手動入力してください。', true);
  } finally { clearTimeout(timeout); }
}
const state = date => stateAt(satellite, record, observer, date);
function drawTrack(now) {
  if (!map) return;
  const segments = []; let segment = [], previous = null;
  for (let i = 0; i <= 120; i++) {
    const s = state(new Date(now.getTime() + i * 120000));
    if (!s || !Number.isFinite(s.lat) || !Number.isFinite(s.lng)) continue;
    if (previous !== null && Math.abs(s.lng - previous) > 180) { if (segment.length > 1) segments.push(segment); segment = []; }
    segment.push([s.lat,s.lng]); previous = s.lng;
  }
  if (segment.length > 1) segments.push(segment);
  track?.remove(); track = L.polyline(segments, { color:'#a89cff', weight:2, dashArray:'6 6' }).addTo(map);
}
let lastTrack = 0;
function tick() {
  const now = new Date(); show('clock', now.toISOString().slice(11,19) + ' UTC');
  if (!record) return;
  const s = state(now);
  if (!s || !Number.isFinite(s.elevation)) { notice('軌道計算に失敗しました。新しい TLE を取得してください。', true); return; }
  show('elevation', s.elevation.toFixed(1)+'°'); show('azimuth', s.azimuth.toFixed(1)+'°');
  show('altitude', Math.round(s.altitude).toLocaleString()+' km'); show('range', Math.round(s.range).toLocaleString()+' km');
  show('velocity', s.speed.toFixed(2)+' km/s'); show('sun', s.sunElevation.toFixed(1)+'°');
  show('light', s.shadow ? '地球の影' : '太陽光を受光'); show('position', s.lat.toFixed(3)+', '+s.lng.toFixed(3));
  $('visibility').dataset.visible = String(s.visible);
  show('vis-title', s.visible ? '可視の可能性あり' : s.elevation >= 0 ? '地平線上' : '地平線の下');
  const reasons = [];
  if (s.elevation < 10) reasons.push('仰角が低い');
  if (s.sunElevation > -6) reasons.push('観測地が明るい');
  if (s.shadow) reasons.push('衛星が地球の影にある');
  show('vis-note', reasons.length ? reasons.join(' · ') : '仰角・空の暗さ・照明の条件を満たしています。');
  if (map) {
    if (!marker) marker = L.circleMarker([s.lat,s.lng], { radius:8, color:'#62d9ec', fillOpacity:1 }).addTo(map).bindPopup('衛星');
    else marker.setLatLng([s.lat,s.lng]);
    if (following) map.panTo([s.lat,s.lng], { animate:false });
    if (Date.now()-lastTrack > 60000 || !track) { drawTrack(now); lastTrack = Date.now(); }
  }
  if (Date.now()-lastForecast > 60000 || !lastForecast) {
    const passes = forecast(state, now);
    const body = $('passes'); body.replaceChildren();
    if (!passes.length) { const row = body.insertRow(); const cell = row.insertCell(); cell.colSpan=4; cell.textContent='24時間以内に該当する通過はありません。'; }
    for (const p of passes) {
      const row = body.insertRow();
      for (const value of [p.ongoing ? '通過中' : dateFormat.format(new Date(p.start)), p.max.toFixed(1)+'°', p.duration+' 分', p.visible ? '可視候補' : '条件未達']) row.insertCell().textContent = value;
    }
    lastForecast = Date.now();
  }
}
function setLocation(lat,lng,alt) {
  if (![lat,lng,alt].every(Number.isFinite) || Math.abs(lat)>90 || Math.abs(lng)>180 || alt < -1 || alt>20) { show('location-note','地点の入力範囲を確認してください。'); return; }
  observer = {lat,lng,alt}; $('lat').value=lat; $('lng').value=lng; $('height').value=alt;
  show('location', lat.toFixed(4)+', '+lng.toFixed(4)+' · '+alt.toFixed(3)+' km');
  show('location-note','観測地点を更新しました。');
  station?.setLatLng([lat,lng]); following=false; $('center').textContent='衛星に追従'; map?.panTo([lat,lng]);
  lastForecast=0; tick();
}
initializeMap();
$('satellite').addEventListener('change', () => refresh());
$('refresh').addEventListener('click', () => refresh(true));
$('center').addEventListener('click', () => {
  if (!map || !marker) return;
  following = !following; $('center').textContent = following ? '追従を停止' : '衛星に追従';
  if (following) map.panTo(marker.getLatLng());
});
$('location-form').addEventListener('submit', e => { e.preventDefault(); setLocation(Number($('lat').value), Number($('lng').value), Number($('height').value)); });
$('tokyo').addEventListener('click', () => setLocation(tokyo.lat,tokyo.lng,tokyo.alt));
$('gps').addEventListener('click', () => {
  if (!navigator.geolocation || !window.isSecureContext) { show('location-note','位置情報には HTTPS または localhost が必要です。'); return; }
  $('gps').disabled=true; show('location-note','位置情報を取得しています…');
  navigator.geolocation.getCurrentPosition(p => {
    const alt = p.coords.altitude === null ? 0 : p.coords.altitude / 1000;
    setLocation(p.coords.latitude,p.coords.longitude,alt); $('gps').disabled=false;
  }, () => { show('location-note','位置情報を取得できませんでした。権限を確認するか手入力してください。'); $('gps').disabled=false; }, { timeout:10000 });
});
$('tle-form').addEventListener('submit', e => {
  e.preventDefault();
  try {
    if (!window.satellite) throw new Error('軌道ライブラリを読み込めません。');
    const tle = parseTle($('tle-input').value);
    ++requestId; controller?.abort();
    install(tle, '手動入力'); notice('手動 TLE を適用しました。衛星選択を変更すると選択中の衛星に戻ります。');
  } catch (error) { notice(error.message, true); }
});
setInterval(tick,1000);
refresh();
