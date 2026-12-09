const cashTypes = new Set(['income', 'pendingin', 'expense', 'payment', 'saving', 'pendingout']);

function canAffectCash(movement, balanceDate) {
 return movement.currency === 'CRC' && Boolean(balanceDate) &&
  movement.date >= balanceDate && cashTypes.has(movement.type);
}

function defaultCashEffect(movement, balanceDate) {
 return ['income', 'expense'].includes(movement.type) && canAffectCash(movement, balanceDate);
}

function classifyCardNotice(label) {
 const value = String(label || '').trim().normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
 if (value === 'debito') return {type: 'expense', debitNotice: true};
 if (value === 'credito') return {type: 'credit'};
 return {type: 'pendingout'};
}

function applyNoticeToBalance(movement, baseline, includeSinpe=false) {
 // An email timestamp does not establish whether a same-day charge is in the confirmed balance.
 const incoming = movement.sinpeIn === true && movement.type === 'income';
 const transfer = movement.sinpeOut === true && movement.type === 'pendingout';
 const debit = movement.debitNotice === true && movement.type === 'expense';
 const afterBalance = movement.date > baseline.date || ((incoming || transfer) && movement.date === baseline.date &&
  Number.isFinite(movement.occurredAt) && Number.isFinite(baseline.confirmedAt) &&
  movement.occurredAt > baseline.confirmedAt);
 return {...movement, cashEffect: movement.authenticated === true && (incoming || debit || (transfer && includeSinpe)) &&
  afterBalance && canAffectCash(movement, baseline.date)};
}

if (typeof module !== 'undefined') module.exports = {canAffectCash, defaultCashEffect, classifyCardNotice, applyNoticeToBalance};

function parseConfirmedBalance(value) {
 const text = String(value).trim().replace(/^₡\s*/, '').replace(/\s/g, '');
 if (/^\d+(?:[.,]\d{1,2})?$/.test(text)) return Number(text.replace(',', '.'));
 if (/^\d{1,3}(?:[.]\d{3})+(?:,\d{1,2})?$/.test(text)) return Number(text.replaceAll('.', '').replace(',', '.'));
 if (/^\d{1,3}(?:,\d{3})+(?:[.]\d{1,2})?$/.test(text)) return Number(text.replaceAll(',', ''));
 return NaN;
}

if (typeof module !== 'undefined') module.exports.parseConfirmedBalance = parseConfirmedBalance;

function balanceIsRecent(balanceDate, date) {
 const age = (Date.parse(date) - Date.parse(balanceDate)) / 86400000;
 return Number.isInteger(age) && age >= 0 && age <= 2;
}

if (typeof module !== 'undefined') module.exports.balanceIsRecent = balanceIsRecent;
