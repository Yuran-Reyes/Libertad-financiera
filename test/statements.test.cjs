const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseStatement, reconcileStatement } = require('../statements.js');
const header = 'fecha,referencia,moneda,monto,descripcion\n';

test('lee fechas válidas, montos con signo y descripciones CSV', () => {
 const rows = parseStatement('\uFEFF' + header + '2026-05-31,0090,USD,-25.50,"Compra, ""café"""\r\n2026-06-01,Z1,CRC,100,Depósito');
 assert.equal(rows[0].note, 'Compra, "café"');
 assert.equal(rows[0].reference, '0090');
 assert.equal(rows[0].amount, 25.50);
 assert.equal(rows[1].type, 'pendingin');
 assert.throws(() => parseStatement(header + '2026-02-30,Z1,CRC,100,Depósito'), /Revise/);
 assert.throws(() => parseStatement(header + '2026-02-20,Z1,CRC,100,"campo abierto'), /inválido/);
});

test('enlaza un aviso BAC exacto sin cambiar su saldo ni crear un movimiento', () => {
 const rows = parseStatement(header + '2026-05-31,90,USD,-25,Comercio');
 const original = {id:'gmail-bac-90', sourceRef:'90', date:'2026-05-31', amount:25, currency:'USD', type:'credit', cashEffect:false};
 const first = reconcileStatement(rows, [original], 'tarjeta', 'bac');
 assert.equal(first.results[0].status, 'Aviso conciliado');
 assert.equal(first.tx.length, 1);
 assert.equal(first.tx[0].type, 'credit');
 assert.equal(first.tx[0].cashEffect, false);
 assert.equal(original.statementId, undefined);
 assert.equal(reconcileStatement(rows, first.tx, 'tarjeta', 'bac').results[0].status, 'Ya registrado');
});

test('registra movimientos nuevos como pendientes y deja casos ambiguos en revisión', () => {
 const rows = parseStatement(header + '2026-05-31,90,USD,-25,Compra\n2026-05-31,91,CRC,25,Depósito');
 const manual = {id:'manual', date:'2026-05-31', currency:'USD', amount:25, type:'expense', cashEffect:false};
 const result = reconcileStatement(rows, [manual], 'cuenta', 'otro');
 assert.deepEqual(result.results.map(x=>x.status), ['Posible duplicado. Revisar','Nuevo pendiente']);
 assert.equal(result.tx[1].type, 'pendingin');
 assert.equal(result.tx[1].currency, 'CRC');
 assert.equal(result.tx[1].cashEffect, false);
});

test('omite todas las filas con una referencia conflictiva', () => {
 const rows = parseStatement(header + '2026-05-31,90,USD,-25,Compra\n2026-05-31,90,USD,-50,Compra');
 const result = reconcileStatement(rows, [], 'cuenta', 'bac');
 assert.equal(result.tx.length, 0);
 assert.deepEqual(result.results.map(x=>x.status), ['Referencia en conflicto','Referencia en conflicto']);
});
