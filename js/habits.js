// Pure habit helpers. Real history is stored privately in suite_data, not the static app.
export const HABIT_KEYS=['gym','reader','meditation','music'];
const dayNumber=date=>Date.parse(date+'T12:00:00Z')/86400000;
export const habitPrefix=profileId=>'habits:'+profileId+':';
export const habitLogId=(profileId,key,date)=>habitPrefix(profileId)+'log:'+key+':'+date;
export function habitRows(rows) {
  const configs=[], logs=[];
  for(const row of rows||[]) {
    const p=row?.payload;
    if(!p||!HABIT_KEYS.includes(p.key))continue;
    if(row.id.includes(':config:'))configs.push(p);
    if(row.id.includes(':log:')&&/^\d{4}-\d{2}-\d{2}$/.test(p.date))logs.push(p);
  }
  return {configs:configs.sort((a,b)=>HABIT_KEYS.indexOf(a.key)-HABIT_KEYS.indexOf(b.key)),logs};
}
export function goalMinutes(config,day) {
  const steps=(config.goalSteps||[]).filter(g=>g.day<=Math.max(1,day)).sort((a,b)=>a.day-b.day);
  return steps.at(-1)?.minutes||config.goalSteps?.[0]?.minutes||5;
}
export function habitSummary(config,records,today) {
  const dedup=new Map();
  for(const r of records)if(r.key===config.key&&r.date<=today)dedup.set(r.date,r);
  const history=[...dedup.values()].sort((a,b)=>a.date.localeCompare(b.date));
  const current=history.find(r=>r.date===today), last=history.at(-1);
  const total=(config.baselineCount||0)+history.length;
  const calendar=config.type==='calendar';
  const day=calendar?Math.max(1,config.calendarBaseDay+Math.round(dayNumber(today)-dayNumber(config.calendarBaseDate))):total;
  const target=goalMinutes(config,calendar?day:total+(current?0:1));
  const nextTarget=goalMinutes(config,calendar?day+1:total+1);
  const weekday=new Date(today+'T12:00:00Z').getUTCDay();
  const routine=calendar?config.schedule?.[weekday]:null;
  const rest=calendar&&routine==='Descanso'&&!current;
  const minutes=history.reduce((sum,r)=>sum+(Number(r.minutes)||0),0);
  const med=history.filter(r=>r.kind==='Meditación');
  const book=[...history].reverse().find(r=>r.book&&Number.isFinite(r.page));
  const booksFinished=new Set(history.filter(r=>r.finished).map(r=>r.book)).size;
  return {history,current,last,total,day,target,nextTarget,routine,rest,minutes,medSessions:med.length,medMinutes:med.reduce((n,r)=>n+(Number(r.minutes)||0),0),book,booksFinished};
}
export function secureChatURL(value){
 try{const u=new URL(value);return u.origin==='https://chatgpt.com'&&u.pathname.startsWith('/c/')?u.href:'';}catch{return ''}
}
