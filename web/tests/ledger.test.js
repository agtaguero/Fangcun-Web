'use strict';
const assert = require('node:assert/strict');
const L = require('../src/ledger');
const csv = (s, n) => L.parseCSV(s, n);
assert.equal(L.money('（￥１２，３４５．６７）'), -1234567n);
assert.equal(L.money('-.50'), -50n);
assert.equal(L.money('1.20e2元'), 12000n);
assert.equal(L.money('900719925474099.23'), 90071992547409923n);
for (const v of ['0.005', '-1-', '1,23', '-+20', '', '.', 'NaN', '1e99']) assert.throws(() => L.money(v));
for (const v of ['100.000001', '-1', '5.1234567']) assert.throws(() => L.percent(v));
for (const n of [1n, -1n]) assert.equal(L.fee(n * 250n, L.percent('0.6%')), n * 2n);
assert.equal(L.fee(1n, L.percent('50%')), 1n);
assert.equal(L.fee(1n, L.percent('49.999999%')), 0n);
const a = csv('店铺;编号;金额\r\nA;001;2.50\r\nA;001;-2.50\r\n\r\nB;001;5.00\r\nC;001;1.00\r\n');
const b = csv('门店,订单号,到账\nA,001,0\nB,001,4.96\nD,001,1\n');
const o = {
  left_key: '店铺,编号',
  right_key: '门店,订单号',
  left_amount: '金额',
  right_amount: '到账',
  fee_rate: '0.6',
  tolerance: '0.01',
  trace: true
};
const report = L.reconcile(a, b, o);
assert.deepEqual(report.groups.map(g => g.status), ['笔数不符', '一致', '仅左表', '仅右表']);
assert.equal(report.sheets['异常定位'][4][6], 6);
assert.equal(report.groups[0].fee, 0n);
assert.equal(L.reconcile(a, b, {
  ...o,
  tolerance: '0'
}).groups[1].status, '金额不符');
assert.equal(L.reconcile(a, b, {
  left_key: '编号',
  right_key: '订单号'
}).groups[0].status, '笔数不符');
assert.throws(() => L.reconcile(csv('A,B\n,2'), b));
assert.throws(() => L.flow({
  steps: [{
    id: 'other'
  }]
}));
assert.throws(() => csv('A,A\n1,2'));
assert.throws(() => csv('A,B\n"1,2'));
assert.equal(csv('A,B\n"\nhello""",4').rows[0].cells[0], '\nhello"');
assert.deepEqual(L.merge([csv('A,B\n1,2'), csv('B,A\n2,1\n3,2')], true, false).rows, [
  ['A', 'B'],
  ['1', '2'],
  ['2', '3']
]);
assert.equal(L.csv([
  ['=1+1', ' +x', '@cmd', '-9', -900n]
]), '\uFEFF"\'=1+1","\' +x","\'@cmd","\'-9","-9.00"\r\n');
console.log('Ledger tests passed.');
