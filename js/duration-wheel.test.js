import test from 'node:test';import assert from 'node:assert/strict';import {wheelValue,MAX_HOURS,durationWheel,contributionWheel} from './duration-wheel.js';
test('hours slide without arbitrary 168h cap; minutes roll over',()=>{ assert.equal(wheelValue(168,1,0,MAX_HOURS),169);assert.equal(wheelValue(0,-1,0,MAX_HOURS),0);assert.equal(wheelValue(59,1,0,59,true),0);assert.equal(wheelValue(0,-1,0,59,true),59);});
test('wheel markup preserves hour/minute values and contribution is bounded',()=>{ const s=durationWheel(400*60+37,{simple:true});assert.match(s,/id="editHours"\s+value="400"/);assert.match(s,/id="editMinutes"\s+value="37"/);assert.match(contributionWheel(60,60),/data-max="60"/);});

