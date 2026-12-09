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

test('agrupa estados por tarjeta enmascarada y mantiene el corte más reciente',()=>{
 const {latestBacCardReports}=require('../bac-statement.js');
 const masked=synthetic.replace('Fecha de corte:', '\n************1234\nFecha de corte:');
 const previous=parseBacCardStatement(masked.replace('25-NOV-26','24-NOV-26'));
 const newest=parseBacCardStatement(masked);
 assert.equal(newest.last4,'1234');
 assert.deepEqual(latestBacCardReports([{reports:[previous,newest]}]),[newest]);
});

test('separa crédito y capital social de un aviso de cobro',()=>{
 const {parseCoopecajaCollection}=require('../bac-statement.js');
 const body='Monto pendiente correspondiente a sus Créditos por un monto de 10,500.25 Colones y Capital Social por un monto de 2,000.20 Colones.';
 assert.deepEqual(parseCoopecajaCollection('Gestión de Cobros Coopecaja',body),{
  amount:12500.45,credits:10500.25,capitalSocial:2000.20,currency:'CRC'
 });
 assert.equal(parseCoopecajaCollection('Promoción',body),null);
 assert.equal(parseCoopecajaCollection('Gestión de Cobros',body.replace('2,000.20','2,00.20')),null);
});

test('lee el mínimo del BN en las dos monedas con un vencimiento común',()=>{
 const {parseBnCardStatement}=require('../bac-statement.js');
 const text='17/12/2026 Pago mínimo en colones 4,000.00 0.00\n17/12/2026 Pago mínimo en dólares 20.00 0.00';
 assert.deepEqual(parseBnCardStatement(text),{due:'2026-12-17',minimumCRC:4000,minimumUSD:20});
 assert.equal(parseBnCardStatement(text.replace('17/12/2026','18/12/2026')),null);
});
