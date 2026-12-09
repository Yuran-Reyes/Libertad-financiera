function recoveryPlan(budget, debts, date) {
 const {income, living, buffer, fx} = budget;
 const active = debts.filter(debt => debt.balance !== 0 || debt.minimum > 0);
 const unknown = active.filter(debt => debt.minimum == null).length;
 const crc = active.filter(debt => debt.currency === 'CRC').reduce((total, debt) => total + (debt.minimum ?? 0), 0);
 const usd = active.filter(debt => debt.currency === 'USD').reduce((total, debt) => total + (debt.minimum ?? 0), 0);
 const needsRate = usd > 0 && !(fx > 0);
 const target = buffer ?? 0;
 const margin = income == null || living == null || unknown || needsRate
  ? null : Math.round((income - living - crc - (usd ? usd * fx : 0)) * 100) / 100;
 const shortfall = margin == null ? null : Math.max(0, Math.round((target - margin) * 100) / 100);
 const end = new Date(Date.parse(date + 'T00:00:00Z') + 7 * 86400000).toISOString().slice(0, 10);
 const approaching = active.filter(debt => /^\d{4}-\d{2}-\d{2}$/.test(debt.due) && debt.due <= end)
  .sort((a, b) => a.due.localeCompare(b.due));
 return {target, margin, shortfall, unknown, needsRate, approaching};
}
if (typeof module !== 'undefined') module.exports = {recoveryPlan};

function dailyBudget({cash, payday, essentials, fx, debts, date}) {
 const days = (Date.parse(payday) - Date.parse(date)) / 86400000;
 if (!Number.isInteger(days) || days < 1 || !Number.isFinite(essentials) || essentials < 0 || !Number.isFinite(cash)) return null;
 const due = debts.filter(debt => (debt.balance !== 0 || debt.minimum > 0) && debt.due && debt.due <= payday);
 const missing = due.some(debt => debt.minimum == null || (debt.currency === 'USD' && debt.minimum > 0 && !(fx > 0)));
 if (missing) return {missing: true};
 const reserved = due.reduce((amount, debt) => amount + Math.round((debt.minimum || 0) * (debt.currency === 'USD' ? (fx || 0) : 1) * 100), 0) / 100;
 const remaining = Math.round((cash - essentials - reserved) * 100) / 100;
 return {days, reserved, remaining, daily: Math.max(0, Math.floor(remaining / days))};
}

if (typeof module !== 'undefined') module.exports.dailyBudget = dailyBudget;

function remainingReservations(settings, debts, movements, date) {
 const normalize = value => String(value ?? '').trim().toLocaleLowerCase('es-CR');
 const categories = new Set(String(settings.essentialCategories ?? '').split(',').map(normalize).filter(Boolean));
 const included = new Set(Array.isArray(settings.reserveIncludedIds) ? settings.reserveIncludedIds : []);
 const eligible = movements.filter(movement => movement.date <= date);
 const spent = eligible.filter(movement => settings.reserveDate && movement.date >= settings.reserveDate &&
  !included.has(movement.id) && movement.type === 'expense' && movement.cashEffect &&
  movement.currency === 'CRC' && categories.has(normalize(movement.category)));
 const essentials = settings.dailyEssentials == null ? null :
  Math.max(0, (Math.round(settings.dailyEssentials * 100) - spent.reduce((sum, item) => sum + Math.round(item.amount * 100), 0)) / 100);
 const remainingDebts = debts.map(debt => {
  if (!debt.id || !debt.due || debt.minimum == null) return debt;
  const paid = eligible.filter(movement => movement.type === 'payment' && movement.debtId === debt.id &&
   movement.appliedDue === debt.due && movement.currency === debt.currency);
  const minimum = Math.max(0, (Math.round(debt.minimum * 100) - paid.reduce((sum, item) => sum + Math.round(item.amount * 100), 0)) / 100);
  return {...debt, minimum};
 });
 return {essentials, debts: remainingDebts};
}

if (typeof module !== 'undefined') module.exports.remainingReservations = remainingReservations;

function spendingReview(movements, date, essentialCategories) {
 const month = date.slice(0, 7);
 const totals = {CRC:{income:0,expense:0,pending:0},USD:{income:0,expense:0,pending:0}};
 const groups = new Map();
 const services = new Map();
 const normalize = value => String(value ?? '').trim().toLocaleLowerCase('es-CR');
 const essentials = new Set(String(essentialCategories ?? '').split(',').map(normalize));
 for (const movement of movements) {
  if (!totals[movement.currency] || !movement.date.startsWith(month) || movement.date > date) continue;
  const {type, currency, amount} = movement;
  if (type === 'income') totals[currency].income += amount;
  if (['expense','credit'].includes(type)) totals[currency].expense += amount;
  if (['pendingin','pendingout'].includes(type)) totals[currency].pending++;
  if (!['expense','credit'].includes(type) || essentials.has(normalize(movement.category))) continue;
  const merchant = String(movement.note ?? '').replace(/\s*·\s*aviso BAC$/i, '').trim();
  const label = merchant || movement.category || 'Sin descripción';
  const key = currency + ':' + normalize(label);
  const subscription=normalize(movement.category)==='suscripciones';
  if(!subscription&&amount>(currency==='CRC'?5000:10))continue;
  const target=subscription?services:groups;
  const group = target.get(key) || {label, currency, count:0, total:0};
  group.count++;
  group.total += amount;
  target.set(key,group);
 }
 return {totals,subscriptions:[...services.values()].sort((a,b)=>b.count-a.count).slice(0,3), repeated:[...groups.values()].filter(group=>group.count>=2)
  .sort((a,b)=>a.currency.localeCompare(b.currency)||b.total-a.total).slice(0,6)};
}

function debtExitPlan({monthly, debts, afterReservations, commitments, dailyBudget}) {
 const open = debts.filter(debt => debt.balance !== 0 || debt.minimum > 0);
 if (monthly.margin == null) return {stage:'budget'};
 if (monthly.margin < 0) return {stage:'deficit', amount:-monthly.margin};
 if (commitments || afterReservations.some(debt=>debt.minimum!==0)) return {stage:'due'};
 if (!debts.length) return {stage:'debt-data'};
 if (!open.length) return {stage:'saving',amount:Math.max(0,monthly.margin),savings:Math.max(0,Math.min(monthly.target,monthly.margin))};
 const available = Math.max(0, Math.round((monthly.margin-monthly.target)*100)/100);
 if (!available) return {stage:'reserve'};
 if (open.some(debt=>!Number.isFinite(debt.apr)||!Number.isFinite(debt.balance)||debt.balance<=0)) return {stage:'debt-data'};
 if (!dailyBudget || dailyBudget.missing || dailyBudget.remaining <= 0) return {stage:'cash'};
 const focus = [...open].sort((a,b)=>b.apr-a.apr)[0];
 const availableCash = Math.max(0, Math.floor(dailyBudget.remaining));
 return {stage:'debt', focus, amount:Math.min(available,availableCash)};
}

if (typeof module !== 'undefined') Object.assign(module.exports,{spendingReview,debtExitPlan});

function restoreMissingPlan(current, backup) {
 const settings={...current.settings};
 for(const field of ['income','living','buffer','fx','payday','dailyEssentials','essentialCategories']){
  if((settings[field]==null||settings[field]==='')&&backup.settings[field]!=null)settings[field]=backup.settings[field];
 }
 const debts=[...current.debts];
 const normalize=value=>String(value??'').trim().toLocaleLowerCase('es-CR');
 for(const debt of backup.debts){
  const existing=debts.findIndex(item=>item.currency===debt.currency&&(
   (debt.id&&item.id===debt.id)||(normalize(item.name)===normalize(debt.name)&&normalize(item.bank)===normalize(debt.bank))));
  if(existing===-1){
   debts.push(debt);
  }else{
   const target={...debts[existing]};
   for(const field of ['balance','minimum','apr','asof','due']){
    if((target[field]==null||target[field]==='')&&debt[field]!=null)target[field]=debt[field];
   }
   debts[existing]=target;
  }
 }
 const existingPending=Array.isArray(current.emergency?.pending)?current.emergency.pending:[];
 const pending=[...existingPending];
 for(const item of Array.isArray(backup.emergency?.pending)?backup.emergency.pending:[]){
  if(!item||!normalize(item.name))continue;
  const match=pending.findIndex(existing=>(item.id&&existing.id===item.id)||
   (normalize(existing.name)===normalize(item.name)&&(existing.due||existing.date||'')===(item.due||item.date||'')));
  if(match===-1){
   pending.push(item);
  }else{
   const existing=pending[match];
   const additions=Object.fromEntries(['amount','due','statementAsOf','currency','monthlyQuota','paymentsPerMonth'].filter(field=>
    (existing[field]==null||existing[field]==='')&&item[field]!=null).map(field=>[field,item[field]]));
   const correctingStatementQuota=item.id&&item.id===existing.id&&item.overdue===true&&
    item.statementAsOf&&item.statementAsOf===existing.statementAsOf&&
    Number.isFinite(item.monthlyQuota)&&existing.amount===item.monthlyQuota&&
    item.paymentsPerMonth===2&&item.amount===null;
   if(correctingStatementQuota){
    additions.amount=null;
    if(existing.due===existing.statementAsOf&&item.due===null)additions.due=null;
   }
   if(Object.keys(additions).length)pending[match]={...existing,...additions};
  }
 }
 return {...current,settings,debts,emergency:pending.length===existingPending.length&&pending.every((item,index)=>item===existingPending[index])?current.emergency:{...current.emergency,pending}};
}
if (typeof module !== 'undefined') module.exports.restoreMissingPlan = restoreMissingPlan;

function essentialSpendingClass(movement){
 if(!['expense','credit'].includes(movement.type))return '';
 const normalize=value=>String(value||'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
 const category=normalize(movement.category).trim();
 const note=normalize(movement.note);
 if(/^(casa|vivienda|alquiler|renta|hipoteca)$/.test(category)||/\b(?:plata (?:de|para) la casa|alquiler (?:de |para )?(?:la )?casa|cuota de vivienda)\b/.test(note))return 'casa';
 if(/^(gasolina|combustible)$/.test(category)||/\b(?:gasolinera|gasolina|estacion de servicio|unopetrol)\b/.test(note))return 'gasolina';
 if(/^(alimentacion|comida|supermercado|restaurantes?)$/.test(category)||/\b(?:supermercado|restaurant(?:e)?|hamburguesas?|pizza|pollo frito|taco bell|walmart|maxi pali)\b/.test(note))return 'comida';
 return '';
}
if(typeof module!=='undefined')module.exports.essentialSpendingClass=essentialSpendingClass;
