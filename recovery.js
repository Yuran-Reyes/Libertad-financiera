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
