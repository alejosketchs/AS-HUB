import test from 'node:test';
import assert from 'node:assert/strict';
import {pomodoroPlan,pomodoroAt,formatClock,formatDuration,taskBlocks,totalMinutes,totalSpent,remainingSeconds,quadOf,MAX_DURATION_MIN,MAX_SESSION_MIN,durationFromParts,compareTaskDuration,contributionSeconds,focusElapsed,focusNotice} from './tasks-focus.js';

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
  assert.equal(large.minutes,999999);
  assert.equal(taskBlocks({duration_min:MAX_DURATION_MIN+1})[0].minutes,MAX_DURATION_MIN);
});
test('matrix order follows Eisenhower priorities',()=>{
  assert.deepEqual([{urgent:true,important:true},{urgent:false,important:true},{urgent:true,important:false},{urgent:false,important:false}].map(quadOf),[1,2,3,4]);
});
test('formatting rounds countdown up and duration correctly',()=>{
  assert.equal(formatClock(59999),'01:00');
  assert.equal(formatClock(0),'00:00');
  assert.equal(formatDuration(125),'2 h 5 min');
});

test('duration has no practical hour limit and supports exact minutes',()=>{
  assert.equal(durationFromParts(400,37),24037);
  assert.equal(durationFromParts(0,59),59);
  assert.equal(durationFromParts(0,0),0);
  assert.ok(Number.isNaN(durationFromParts(0,60)));
  assert.ok(Number.isNaN(durationFromParts(-1,30)));
});
test('each quadrant can order shortest-first; named blocks count toward total',()=>{
  const a={duration_min:90}, b={duration_min:25}, c={duration_min:12,focus_blocks:[{minutes:20},{minutes:30}]};
  assert.deepEqual([a,b,c].sort(compareTaskDuration),[b,c,a]);
});
test('one focus contribution is max 60 minutes, even for a long task',()=>{
  assert.equal(contributionSeconds(7200,8000),3600);
  assert.equal(contributionSeconds(3600,123),123);
  assert.equal(pomodoroPlan(999999).filter(x=>x.kind==='work').reduce((n,s)=>n+s.ms,0),MAX_SESSION_MIN*60000);
});

test('a break ends at a manual gate even after background throttling',()=>{
  const plan=pomodoroPlan(60*60);
  const start=1000;
  const checkpoint=focusElapsed(plan,0,start,start+43*60000);
  assert.deepEqual(checkpoint,{elapsedMs:30*60000,waiting:true});
  assert.equal(pomodoroAt(plan,checkpoint.elapsedMs).workedSec,25*60);
  assert.deepEqual(focusElapsed(plan,checkpoint.elapsedMs,null,start+90*60000),{elapsedMs:30*60000,waiting:false});
  const resume=start+90*60000;
  assert.equal(pomodoroAt(plan,focusElapsed(plan,checkpoint.elapsedMs,resume,resume+60000).elapsedMs).workedSec,26*60);
  assert.deepEqual(focusElapsed(plan,30*60000,resume,resume+80*60000),{elapsedMs:60*60000,waiting:true});
  assert.equal(pomodoroAt(plan,focusElapsed(plan,60*60000,resume,resume+50*60000).elapsedMs).done,true);
});
test('paused mid-break and one short session are handled correctly',()=>{
  const plan=pomodoroPlan(30*60);
  assert.deepEqual(focusElapsed(plan,27*60000,null,9999999),{elapsedMs:27*60000,waiting:false});
  assert.deepEqual(focusElapsed(plan,27*60000,1000,1000+4*60000),{elapsedMs:30*60000,waiting:true});
  assert.equal(focusElapsed(pomodoroPlan(2*60),0,1000,9999999).elapsedMs,120000);
});
test('cue at halfway, rest start, rest end, and completion exactly once per crossing',()=>{
  const plan=pomodoroPlan(30*60);
  assert.equal(focusNotice(plan,0,12.5*60000),'half');
  assert.equal(focusNotice(plan,12.5*60000,13*60000),null);
  assert.equal(focusNotice(plan,24*60000,25*60000),'break');
  assert.equal(focusNotice(plan,29*60000,30*60000),'ready');
  assert.equal(focusNotice(plan,24*60000,30*60000),'ready');
  assert.equal(focusNotice(plan,30*60000,30*60000),null);
  assert.equal(focusNotice(plan,30*60000,35*60000),'done');
});
