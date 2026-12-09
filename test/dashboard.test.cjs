const test = require('node:test');
const assert = require('node:assert/strict');
const {dashboardPayments,movementMatches} = require('../dashboard.js');

test('clasifica pagos pendientes por vencimiento y deja afuera los pagados', () => {
 const debts=[
  {id:'paid',due:'2026-12-05',minimum:0,balance:10},
  {id:'old',due:'2026-12-06',minimum:10},
  {id:'today',due:'2026-12-07',minimum:20},
  {id:'future',due:'2026-12-08',minimum:30},
  {id:'bad-date',due:'2026-02-30',minimum:30}
 ];
 const commitments=[{id:'settled',date:'2026-12-06',paid:true},{id:'manual',date:'2026-12-04',amount:20}];
 const result=dashboardPayments(debts,commitments,'2026-12-07');
 assert.deepEqual(result.overdue.map(item=>item.id),['manual','old']);
 assert.deepEqual(result.next.map(item=>item.id),['today','future']);
 assert.deepEqual(result.undated.map(item=>item.id),['bad-date']);
});

test('incluye compras a crédito como gasto y conserva entradas ambiguas en revisión', () => {
 assert.equal(movementMatches({type:'credit'},'expense'),true);
 assert.equal(movementMatches({type:'pendingin'},'income'),false);
 assert.equal(movementMatches({type:'pendingin'},'review'),true);
 assert.equal(movementMatches({date:'2026-11-30'},'month','2026-12'),false);
});

test('un atraso informado permanece visible con importe y fecha pendientes', () => {
 const item={name:'Cooperativa de ejemplo',overdue:true,amount:null};
 const alerts=dashboardPayments([], [item,{...item,paid:true}], '2026-12-08');
 assert.equal(alerts.overdue.length,1);
 assert.equal(alerts.overdue[0].amount,null);
 assert.equal(alerts.undated.length,0);
});

test('la reserva conserva cada moneda y señala los atrasos sin importe', () => {
 const {quarterPaymentPlan}=require('../dashboard');
 const groups={
  overdue:[{kind:'commitment',amount:null}],
  next:[{kind:'statement',due:'2026-12-16',crc:1500,usd:10},{kind:'debt',due:'2026-12-20',amount:900,currency:'CRC'}],
  undated:[]
 };
 assert.deepEqual(quarterPaymentPlan(groups,'2026-12-17'),{totals:{CRC:1500,USD:10},unknown:true});
 assert.deepEqual(quarterPaymentPlan(groups,null),{totals:{CRC:2400,USD:10},unknown:true});
});
