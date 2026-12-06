const {test} = require('node:test');
const assert = require('node:assert/strict');
const {defaultCashEffect,classifyCardNotice,applyNoticeToBalance} = require('../balance.js');
const baseline = {date:'2026-12-06'};

test('gastos e ingresos nuevos en colones actualizan el disponible por defecto', () => {
 for (const type of ['expense','income']) assert.equal(defaultCashEffect({type,currency:'CRC',date:baseline.date},baseline.date), true);
 assert.equal(defaultCashEffect({type:'credit',currency:'CRC',date:baseline.date},baseline.date), false);
 assert.equal(defaultCashEffect({type:'expense',currency:'USD',date:baseline.date},baseline.date), false);
});

test('solo la compra identificada como débito posterior al saldo base se aplica automáticamente', () => {
 const classify = (label,date) => applyNoticeToBalance({currency:'CRC',date,authenticated:true,...classifyCardNotice(label)},baseline);
 assert.equal(classify('Débito','2026-12-07').cashEffect,true);
 assert.equal(classify('Débito','2026-12-06').cashEffect,false);
 assert.equal(classify('Crédito','2026-12-07').type,'credit');
 assert.equal(classify('Crédito','2026-12-07').cashEffect,false);
 assert.equal(classify('','2026-12-07').type,'pendingout');
 assert.equal(classify('','2026-12-07').cashEffect,false);
});

test('acepta montos escritos en Android y rechaza entradas ambiguas', () => {
 const {parseConfirmedBalance} = require('../balance.js');
 assert.equal(parseConfirmedBalance('₡45 000'),45000);
 assert.equal(parseConfirmedBalance('45.000,50'),45000.50);
 assert.equal(parseConfirmedBalance('45,000.50'),45000.50);
 assert.equal(parseConfirmedBalance('0'),0);
 assert.ok(Number.isNaN(parseConfirmedBalance('')));
 assert.ok(Number.isNaN(parseConfirmedBalance('45,00.50')));
});

test('un SINPE sin autenticación o sin consentimiento conserva el saldo', () => {
 const notice={type:'pendingout',sinpeOut:true,currency:'CRC',date:'2026-12-07'};
 assert.equal(applyNoticeToBalance(notice,baseline,true).cashEffect,false);
 assert.equal(applyNoticeToBalance({...notice,authenticated:true},baseline).cashEffect,false);
 assert.equal(applyNoticeToBalance({...notice,authenticated:true},baseline,true).cashEffect,true);
});

test('solo confía en fechas de saldo recientes y no futuras', () => {
 const {balanceIsRecent}=require('../balance.js');
 assert.equal(balanceIsRecent('2026-12-04','2026-12-06'),true);
 assert.equal(balanceIsRecent('2026-12-03','2026-12-06'),false);
 assert.equal(balanceIsRecent('2026-12-07','2026-12-06'),false);
 assert.equal(balanceIsRecent(null,'2026-12-06'),false);
});
