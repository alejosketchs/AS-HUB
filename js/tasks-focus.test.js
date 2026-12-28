import test from 'node:test';
import assert from 'node:assert/strict';
import {pomodoroPlan,pomodoroAt,formatClock,formatDuration,taskBlocks,totalMinutes,totalSpent,remainingSeconds,quadOf,MAX_DURATION_MIN} from './tasks-focus.js';

test('25 minute contribution has no trailing break',()=>{
  const plan=pomodoroPlan(25*60);
  assert.deepEqual(plan,[{kind:'work',ms:25*60*1000}]);
  assert.equal(pomodoroAt(plan,25*60000).done,true);
});
test('60 minutes uses 25/5/25/5/10 and adds work time, not breaks',()=>{
  const plan=pomodoroPlan(60*60);
  assert.deepEqual(plan.map(s=>s.ms/60000),[25,5,25,5,10]);
  assert.deepEqual(plan.map(s=>s.kind),['work','break','work','break','work']);
  assert.equal(pomodoroAt(plan,25*60000).kind,'break');
  assert.equal(pomodoroAt(plan,27*60000).workedSec,25*60);
  assert.equal(pomodoroAt(plan,30*60000).kind,'work');
  assert.equal(pomodoroAt(plan,35*60000).workedSec,30*60);
  assert.equal(pomodoroAt(plan,70*60000).done,true);
  assert.equal(pomodoroAt(plan,99999999).workedSec,60*60);
});
test('one minute, final fractional-minute contribution, and empty plans',()=>{
  assert.equal(pomodoroAt(pomodoroPlan(45),1000).workedSec,1);
  assert.equal(pomodoroAt(pomodoroPlan(45),44000).remainingMs,1000);
  assert.equal(pomodoroAt(pomodoroPlan(45),45000).done,true);
  assert.equal(pomodoroAt([],0).done,true);
});
test('legacy task timer is not adopted as focus credit',()=>{
  const blocks=taskBlocks({duration_min:120,timer_elapsed_sec:3600});
  assert.deepEqual(blocks,[{id:'main',title:'Tarea',minutes:120,worked_sec:0}]);
  assert.equal(remainingSeconds(blocks[0]),7200);
});
test('distinct named blocks retain independent progress and totals',()=>{
  const blocks=taskBlocks({duration_min:140,focus_blocks:[
    {id:'a',title:'Guion',minutes:90,worked_sec:3600},
    {id:'b',title:'Dibujo',minutes:50,worked_sec:3000}
  ]});
  assert.equal(totalMinutes(blocks),140);
  assert.equal(totalSpent(blocks),6600);
  assert.equal(remainingSeconds(blocks[0]),1800);
  assert.equal(remainingSeconds(blocks[1]),0);
});
test('invalid durations and progress are bounded',()=>{
  const [b]=taskBlocks({focus_blocks:[{minutes:-4,worked_sec:-3}]});
  assert.equal(b.minutes,1); assert.equal(b.worked_sec,0);
  const [large]=taskBlocks({duration_min:999999});
  assert.equal(large.minutes,MAX_DURATION_MIN);
});
test('matrix order follows Eisenhower priorities',()=>{
  assert.deepEqual([{urgent:true,important:true},{urgent:false,important:true},{urgent:true,important:false},{urgent:false,important:false}].map(quadOf),[1,2,3,4]);
});
test('formatting rounds countdown up and duration correctly',()=>{
  assert.equal(formatClock(59999),'01:00');
  assert.equal(formatClock(0),'00:00');
  assert.equal(formatDuration(125),'2 h 5 min');
});
