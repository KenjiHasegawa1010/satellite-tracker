import test from 'node:test';
import assert from 'node:assert/strict';
import { checksum, parseTle, epochDate, sunPosition, inShadow, forecast, normalize } from '../src/astro.js';
function checked(s) {
  s = s.padEnd(68,' ').slice(0,68);
  let n=0; for (const c of s) n += /\d/.test(c) ? Number(c) : c === '-' ? 1 : 0;
  return s + n%10;
}
const a=checked('1 25544U 98067A   26143.52077593  .00014769  00000+0  26322-3 0  999');
const b=checked('2 25544  51.6416 193.2135 0001719  99.3475 329.8378 15.4947937356884');
test('TLE parsing validates checksum and satellite identifiers', () => {
  assert.ok(checksum(a)); assert.equal(parseTle('ISS\n'+a+'\n'+b).name,'ISS');
  assert.throws(() => parseTle(a+'\n'+b.slice(0,68)+'x'));
  assert.throws(() => parseTle(a+'\n'+checked(b.slice(0,68).replace('25544','12345'))));
});
test('epoch and angles', () => {
  assert.equal(epochDate(a).getUTCFullYear(),2026);
  assert.equal(normalize(-1),359);
});
test('solar vector and cylindrical shadow', () => {
  const sun=sunPosition(new Date('2026-01-01T00:00:00Z'));
  assert.ok(Math.hypot(sun.x,sun.y,sun.z)>140000000);
  assert.equal(inShadow({x:-7000,y:0,z:0},{x:1,y:0,z:0}),true);
  assert.equal(inShadow({x:7000,y:0,z:0},{x:1,y:0,z:0}),false);
});
test('forecast groups samples into passes', () => {
  const start=new Date(0);
  const passes=forecast(d => ({ elevation:d.getTime()<60000?20:0, visible:true }),start,0.05);
  assert.equal(passes.length,1); assert.equal(passes[0].max,20); assert.equal(passes[0].visible,true);
});
