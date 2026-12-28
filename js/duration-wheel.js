// Wheel-style duration picker (pointer, touch, wheel, keyboard).
import { MAX_DURATION_MIN, durationFromParts } from './tasks-focus.js';

export const MAX_HOURS = Math.floor(MAX_DURATION_MIN / 60);
export function wheelValue(value, delta, min, max, wrap = false) {
  const candidate = value + delta;
  if (wrap) return min + ((candidate - min) % (max - min + 1) + (max - min + 1)) % (max - min + 1);
  return Math.max(min, Math.min(max, candidate));
}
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
    const next = current+offset, clipped = !wrap && (next<min||next>max);
    row.textContent = clipped ? '' : String(wheelValue(current,offset,min,max,wrap)).padStart(2,'0');
    row.classList.toggle('is-empty',clipped);
  });
}
export function mountWheels(root) {
  root.querySelectorAll('[data-wheel]').forEach(el=>{
    if(el.dataset.bound) return; el.dataset.bound='1';
    const input=el.querySelector('input');
    let lastY=0, dragId=null, slide=0, moved=false, scroll=0, digits='', digitAt=0, startOffset=0;
    const move=(n)=>{ const value=wheelValue(Number(input.value),n,Number(el.dataset.min),Number(el.dataset.max),el.dataset.wrap==='true');setWheel(el,value); };
    setWheel(el,Number(input.value));
    el.addEventListener('wheel',e=>{
      if(!e.deltaY) return; e.preventDefault();
      scroll+=e.deltaMode===1?e.deltaY*40:e.deltaMode===2?e.deltaY*200:e.deltaY;
      const steps=Math.trunc(scroll/40); if(steps){scroll-=steps*40;move(Math.max(-5,Math.min(5,steps)));}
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

