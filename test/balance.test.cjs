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
 const classify = (label,date) => applyNoticeToBalance({currency:'CRC',date,...classifyCardNotice(label)},baseline);
 assert.equal(classify('Débito','2026-12-07').cashEffect,true);
 assert.equal(classify('Débito','2026-12-06').cashEffect,false);
 assert.equal(classify('Crédito','2026-12-07').type,'credit');
 assert.equal(classify('Crédito','2026-12-07').cashEffect,false);
 assert.equal(classify('','2026-12-07').type,'pendingout');
 assert.equal(classify('','2026-12-07').cashEffect,false);
});
