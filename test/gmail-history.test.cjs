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
