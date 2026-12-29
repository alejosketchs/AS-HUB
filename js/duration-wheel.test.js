import test from 'node:test';import assert from 'node:assert/strict';import {wheelValue,minuteWheelValue,MAX_HOURS,durationWheel,contributionWheel} from './duration-wheel.js';
test('hours slide without arbitrary 168h cap; minutes roll over',()=>{ assert.equal(wheelValue(168,1,0,MAX_HOURS),169);assert.equal(wheelValue(0,-1,0,MAX_HOURS),0);assert.equal(wheelValue(59,1,0,59,true),0);assert.equal(wheelValue(0,-1,0,59,true),59);});
test('wheel markup preserves hour/minute values and contribution is bounded',()=>{ const s=durationWheel(400*60+37,{simple:true});assert.match(s,/id="editHours"\s+value="400"/);assert.match(s,/id="editMinutes"\s+value="37"/);assert.match(contributionWheel(60,60),/data-max="60"/);});


test('minute scroll steps five and wraps without changing existing exact values',()=>{
 assert.equal(minuteWheelValue(0,1,0,59,true),5);assert.equal(minuteWheelValue(55,1,0,59,true),0);
 assert.equal(minuteWheelValue(0,-1,0,59,true),55);assert.equal(minuteWheelValue(37,1,0,59,true),40);
 assert.equal(minuteWheelValue(37,-1,0,59,true),35);
 assert.equal(minuteWheelValue(35,1,1,37),37);assert.equal(minuteWheelValue(37,-1,1,37),35);
 assert.equal(minuteWheelValue(2,0,1,3),2);
});
