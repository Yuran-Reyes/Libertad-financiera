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
