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

test('divide lo que queda hasta el próximo ingreso luego de apartar las cuotas', () => {
 const {dailyBudget}=require('../recovery.js');
 const input={cash:60000,payday:'2026-12-12',date:'2026-12-06',essentials:12000,fx:500,debts:[]};
 input.debts=[{currency:'USD',minimum:12,due:'2026-12-08'},{currency:'CRC',minimum:8000,due:'2026-12-12'},{currency:'CRC',minimum:9000,due:'2026-12-13'}];
 assert.deepEqual(dailyBudget(input),{days:6,reserved:14000,remaining:34000,daily:5666});
 assert.equal(dailyBudget({...input,cash:20000}).daily,0);
 assert.equal(dailyBudget({...input,fx:null}).missing,true);
 assert.equal(dailyBudget({...input,payday:input.date}),null);
});

test('libera reservas solo con gastos configurados y pagos asociados al vencimiento', () => {
 const {remainingReservations}=require('../recovery.js');
 const settings={dailyEssentials:15000,essentialCategories:'Supermercado, gasolina',reserveDate:'2026-12-05',reserveIncludedIds:['anterior']};
 const debts=[{id:'a',minimum:12000,currency:'CRC',due:'2026-12-11'}];
 const expense={type:'expense',category:'supermercado',cashEffect:true,currency:'CRC',amount:3000,date:'2026-12-06'};
 const pay={type:'payment',debtId:'a',appliedDue:'2026-12-11',currency:'CRC',amount:7000,date:'2026-12-06'};
 const movements=[{...expense,id:'anterior'},{...expense,id:'nuevo'},{...expense,id:'sin evidencia',cashEffect:false},pay,{...pay,appliedDue:'2026-11-11'}];
 const result=remainingReservations(settings,debts,movements,'2026-12-06');
 assert.equal(result.essentials,12000);
 assert.equal(result.debts[0].minimum,5000);
 assert.equal(debts[0].minimum,12000);
});

test('prioriza faltantes y cuotas antes de sugerir un abono o pasar a ahorro', () => {
 const {debtExitPlan}=require('../recovery.js');
 const debts=[{name:'A',balance:12000,minimum:100,apr:20},{name:'B',balance:12000,minimum:200,apr:32}];
 const input={monthly:{margin:5000,target:1000},debts,afterReservations:[],commitments:0,dailyBudget:{remaining:3000}};
 assert.equal(debtExitPlan({...input,monthly:{margin:-400,target:0}}).stage,'deficit');
 assert.equal(debtExitPlan({...input,commitments:1}).stage,'due');
 assert.equal(debtExitPlan({...input,dailyBudget:null}).stage,'cash');
 assert.equal(debtExitPlan(input).focus.name,'B');
 assert.equal(debtExitPlan(input).amount,3000);
 assert.equal(debtExitPlan({...input,debts:[]}).stage,'debt-data');
 assert.equal(debtExitPlan({...input,debts:[{balance:0,minimum:0,apr:20}]}).stage,'saving');
});

test('resume movimientos por moneda y señala compras pequeñas repetidas', () => {
 const {spendingReview}=require('../recovery.js');
 const sale={date:'2026-12-05',type:'expense',currency:'CRC',amount:1500,note:'Cafetería · aviso BAC',category:'Comidas fuera'};
 const inputs=[sale,{...sale,note:'Cafetería'},{...sale,category:'Básicos'},
  {...sale,type:'pendingout'},{...sale,type:'income',amount:25000},
  {...sale,currency:'USD',amount:5,type:'credit'},{...sale,date:'2026-11-30'}];
 const r=spendingReview(inputs,'2026-12-06','Básicos');
 assert.deepEqual(r.totals.CRC,{income:25000,expense:4500,pending:1});
 assert.equal(r.totals.USD.expense,5);
 assert.deepEqual(r.repeated,[{label:'Cafetería',currency:'CRC',count:2,total:3000}]);
});

test('reutiliza el plan del respaldo sin reemplazar el saldo ni los movimientos',()=>{
 const {restoreMissingPlan}=require('../recovery.js');
 const current={settings:{income:null,living:100},tx:[{id:'local'}],debts:[],emergency:{reportedAvailable:45}};
 const backup={settings:{income:250,living:80},tx:[{id:'old'}],debts:[{id:'loan',name:'Préstamo',currency:'CRC',minimum:20}],emergency:{reportedAvailable:100}};
 const result=restoreMissingPlan(current,backup);
 assert.equal(result.settings.income,250);
 assert.equal(result.settings.living,100);
 assert.equal(result.debts[0].id,'loan');
 assert.equal(result.tx,current.tx);
 assert.equal(result.emergency,current.emergency);
});
