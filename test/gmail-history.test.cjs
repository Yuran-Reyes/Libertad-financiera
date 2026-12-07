const test=require('node:test');
const assert=require('node:assert/strict');
const {gmailHistoryStart,gmailCostaRicaAfter,gmailHistoricalNotice}=require('../gmail-history.js');

test('la búsqueda inicial recupera 45 días y respeta la medianoche de Costa Rica',()=>{
 assert.equal(gmailHistoryStart('2026-12-07'),'2026-10-23');
 assert.equal(gmailCostaRicaAfter('2026-12-07'),Date.parse('2026-12-07T06:00:00Z')/1000-1);
 assert.equal(gmailCostaRicaAfter('2026-11-31'),null);
});
test('ningún aviso histórico modifica el saldo confirmado',()=>{
 const notice={type:'expense',cashEffect:true,authenticated:true};
 assert.deepEqual(gmailHistoricalNotice(notice),{...notice,type:'pendingout',cashEffect:false});
 assert.equal(gmailHistoricalNotice({...notice,authenticated:false}),null);
});

test('una compra BAC autenticada pasa a Gastos sin aplicarse de nuevo al saldo',()=>{
 const {classifyBacPurchase}=require('../gmail-history.js');
 const row={id:'gmail-bac-7777',sourceMessage:'abc123',authenticated:true,bankPurchase:true,type:'pendingout',amount:1250,currency:'CRC',date:'2026-12-06'};
 assert.equal(classifyBacPurchase(row).type,'expense');
 assert.equal(classifyBacPurchase(row).cashEffect,false);
 assert.equal(classifyBacPurchase({...row,bankPurchase:false, sinpeOut:true}),null);
 assert.equal(classifyBacPurchase(row,{...row,sourceMessage:'other'}),null);
 assert.equal(classifyBacPurchase(row,{...row,cashEffect:true}).cashEffect,true);
});
