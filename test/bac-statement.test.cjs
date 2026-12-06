const {test}=require('node:test');
const assert=require('node:assert/strict');
const {parseBacCardStatement}=require('../bac-statement.js');
const synthetic=[
 'NÚMERO DE TARJETA  LÍMITE DE CRÉDITO',
 'Fecha de corte: 25-NOV-26',
 'Fecha límite pago mínimo: 10-DIC-26',
 'Total pago mínimo 1,200.00 5.00 Total pago de contado 4,200.00 20.00'
].join('\n');

test('extrae fecha y pagos al corte por moneda de una tarjeta BAC',()=>{
 assert.deepEqual(parseBacCardStatement(synthetic),{
  cut:'2026-11-25',due:'2026-12-10',minimumCRC:1200,minimumUSD:5,fullCRC:4200,fullUSD:20
 });
 assert.equal(parseBacCardStatement(synthetic.replace('10-DIC-26','31-NOV-26')),null);
 assert.equal(parseBacCardStatement(synthetic.replace('LÍMITE DE CRÉDITO','Saldo de cuenta')),null);
});
