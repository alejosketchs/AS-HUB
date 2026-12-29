// Wheel-style duration picker (pointer, touch, wheel, keyboard).
import { MAX_DURATION_MIN, durationFromParts } from './tasks-focus.js';

export const MAX_HOURS = Math.floor(MAX_DURATION_MIN / 60);
export function wheelValue(value, delta, min, max, wrap = false) {
  const candidate = value + delta;
  if (wrap) return min + ((candidate - min) % (max - min + 1) + (max - min + 1)) % (max - min + 1);
  return Math.max(min, Math.min(max, candidate));
}
// Keep existing exact minute values until a gesture; every scroll row then lands on a five-minute tick.
export function minuteWheelValue(value, delta, min, max, wrap=false) {
  const ticks=[];
  for(let n=Math.ceil(min/5)*5;n<=max;n+=5)ticks.push(n);
  if(!ticks.length||ticks[0]!==min)ticks.unshift(min);
  if(ticks.at(-1)!==max && !wrap)ticks.push(max);
  if(!delta)return Math.min(max,Math.max(min,value));
  const i=ticks.indexOf(value);
  let next;
  if(i>=0)next=i+delta;
  else if(delta>0){const j=ticks.findIndex(n=>n>value);next=(j<0?ticks.length:j)+delta-1;}
  else {const j=ticks.findLastIndex(n=>n<value);next=j+delta+1;}
  if(wrap)return ticks[((next%ticks.length)+ticks.length)%ticks.length];
  return ticks[Math.max(0,Math.min(ticks.length-1,next))];
}
const stepped=(value,delta,min,max,wrap,unit)=>unit==='hours'?wheelValue(value,delta,min,max,wrap):minuteWheelValue(value,delta,min,max,wrap);
function wheelHTML(label, value, {unit, min = 0, max, wrap = false, id = '', data = ''}) {
  return `<div class="tgs-wheel-col"><span class="tgs-wheel-label">${label}</span>
  <div class="tgs-wheel" data-wheel data-min="${min}" data-max="${max}" data-wrap="${wrap}" data-unit="${unit}" role="spinbutton" tabindex="0" aria-label="${label}" aria-valuemin="${min}" ${unit === 'hours' ? '' : 'aria-valuemax="'+max+'"'} aria-valuenow="${value}">
    <input type="hidden" ${id ? 'id="'+id+'"' : ''} ${data ? 'data-'+data : ''} value="${value}">
    ${[-2,-1,0,1,2].map(n => `<span class="tgs-wheel-row ${n===0?'is-selected':''}" data-offset="${n}" aria-hidden="true"></span>`).join('')}
  </div></div>`;
}
export function durationWheel(total, {simple = false} = {}) {
  const hours = Math.floor(total/60), minutes = total%60;
  return `<div class="tgs-wheel-pair">${wheelHTML('Horas',hours,{unit:'hours',max:MAX_HOURS,id:simple?'editHours':'',data:simple?'':'hours'})}
    ${wheelHTML('Minutos',minutes,{unit:'minutes',max:59,wrap:true,id:simple?'editMinutes':'',data:simple?'':'minutes'})}</div>`;
}
export function contributionWheel(minutes, max) {
  return `<div class="tgs-wheel-single">${wheelHTML('Minutos de enfoque',minutes,{unit:'contribution',min:1,max,id:'focusContribution'})}</div>`;
}
export function setWheel(el, value, max = Number(el.dataset.max)) {
  el.dataset.max = String(max);
  const min = Number(el.dataset.min), wrap = el.dataset.wrap === 'true';
  const current = Math.max(min,Math.min(max,Math.round(Number(value)||0)));
  const input=el.querySelector('input'); input.value=String(current);
  el.setAttribute('aria-valuenow',String(current));
  if(el.dataset.unit !== 'hours') el.setAttribute('aria-valuemax',String(max));
  el.setAttribute('aria-valuetext', current + (el.dataset.unit === 'hours' ? ' horas' : ' minutos'));
  el.querySelectorAll('[data-offset]').forEach(row=>{
    const offset = Number(row.dataset.offset);
    const next=stepped(current,offset,min,max,wrap,el.dataset.unit);
    const prev=stepped(current,offset-Math.sign(offset),min,max,wrap,el.dataset.unit);
    const clipped=!wrap&&offset!==0&&next===prev;
    row.textContent = clipped ? '' : String(next).padStart(2,'0');
    row.classList.toggle('is-empty',clipped);
  });
}
export function mountWheels(root) {
  root.querySelectorAll('[data-wheel]').forEach(el=>{
    if(el.dataset.bound) return; el.dataset.bound='1';
    const input=el.querySelector('input');
    let lastY=0, dragId=null, slide=0, moved=false, scroll=0, digits='', digitAt=0, startOffset=0;
    const move=(n)=>{ const value=stepped(Number(input.value),n,Number(el.dataset.min),Number(el.dataset.max),el.dataset.wrap==='true',el.dataset.unit);setWheel(el,value); };
    setWheel(el,Number(input.value));
    el.addEventListener('wheel',e=>{
      if(!e.deltaY) return; e.preventDefault();
      scroll+=e.deltaMode===1?e.deltaY*40:e.deltaMode===2?e.deltaY*200:e.deltaY;
      const steps=Math.trunc(scroll/40); if(steps){scroll=el.dataset.unit==='hours'?scroll-steps*40:0;move(el.dataset.unit==='hours'?Math.max(-5,Math.min(5,steps)):Math.sign(steps));}
    },{passive:false});
    el.addEventListener('pointerdown',e=>{
      if(e.button!==0||dragId!==null)return;
      dragId=e.pointerId;lastY=e.clientY;slide=0;moved=false;
      startOffset=Number(e.target.closest('[data-offset]')?.dataset.offset||0);
      el.setPointerCapture?.(e.pointerId);el.focus({preventScroll:true});
    });
    el.addEventListener('pointermove',e=>{
      if(e.pointerId!==dragId)return;
      slide+=lastY-e.clientY;lastY=e.clientY;
      if(Math.abs(slide)>7)moved=true;
      const row=el.querySelector('.tgs-wheel-row').getBoundingClientRect().height||32;
      const steps=Math.trunc(slide/row);
      if(steps){slide-=steps*row;move(steps);}
    });
    el.addEventListener('pointerup',e=>{
      if(e.pointerId!==dragId)return;
      if(!moved && startOffset)move(startOffset);
      else if(moved && Math.abs(slide)>16)move(Math.sign(slide));
      dragId=null;slide=0;
    });
    el.addEventListener('pointercancel',()=>{dragId=null;slide=0;});
    el.addEventListener('keydown',e=>{
      const command={ArrowUp:1,ArrowDown:-1,PageUp:10,PageDown:-10}[e.key];
      if(command){e.preventDefault();digits='';move(command);return;}
      if(e.key==='Home'){e.preventDefault();setWheel(el,Number(el.dataset.min));return;}
      if(e.key==='End'&&el.dataset.unit!=='hours'){e.preventDefault();setWheel(el,Number(el.dataset.max));return;}
      if(/^\d$/.test(e.key)&&!e.metaKey&&!e.ctrlKey&&!e.altKey){
        e.preventDefault();const now=Date.now();digits=(now-digitAt<1000?digits:'')+e.key;digitAt=now;
        const v=Number(digits);if(Number.isSafeInteger(v)&&v<=Number(el.dataset.max))setWheel(el,v);
        else {digits=e.key;setWheel(el,Number(digits));}
      }
    });
  });
}
export const readWheelDuration = (hours, minutes) => durationFromParts(Number(hours.value), Number(minutes.value));

