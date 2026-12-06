const { test } = require('node:test');
const assert = require('node:assert/strict');
const { recoveryPlan } = require('../recovery.js');

test('calcula el faltante a la meta con las cuotas de ambas monedas', () => {
 const plan = recoveryPlan({income:500000,living:380000,buffer:30000,fx:500}, [
  {currency:'CRC',minimum:90000,due:'2026-12-13'},
  {currency:'USD',minimum:100,due:'2026-12-01'},
  {currency:'USD',minimum:0,balance:0,due:'2026-12-06'},
  {currency:'CRC',minimum:0,due:'2026-12-14'}
 ], '2026-12-06');
 assert.equal(plan.margin, -20000);
 assert.equal(plan.shortfall, 50000);
 assert.deepEqual(plan.approaching.map(debt=>debt.due), ['2026-12-01','2026-12-13']);
});

test('deja pendiente la meta cuando falta el tipo de cambio o una cuota', () => {
 const budget = {income:100,living:50,buffer:null,fx:null};
 const usd = recoveryPlan(budget, [{currency:'USD',minimum:1}], '2026-12-06');
 assert.equal(usd.needsRate, true);
 assert.equal(usd.margin, null);
 const unknown = recoveryPlan(budget, [{currency:'CRC',minimum:null}], '2026-12-06');
 assert.equal(unknown.unknown, 1);
 assert.equal(unknown.shortfall, null);
 assert.equal(recoveryPlan(budget, [], '2026-12-06').target, 0);
});
