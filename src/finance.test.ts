import test from 'node:test';import assert from 'node:assert/strict';import * as F from './finance';import type {Tx} from './finance';
const tx=(over:Partial<Tx>={}):Tx=>({id:F.id(),name:'Teste',kind:'expense',amount:10000,date:'2025-01-10',category:'Outros',account:'a',paid:true,...over});
test('parcelas preservam centavos e vencimentos em meses curtos',()=>{const p=F.installments(tx({amount:10001,date:'2025-01-31'}),3);assert.deepEqual(p.map(r=>r.amount),[3334,3334,3333]);assert.deepEqual(p.map(r=>r.date),['2025-01-31','2025-02-28','2025-03-31']);assert.equal(p[1].paid,false)});
test('fechamento e vencimento de fatura',()=>{const c={id:'c',name:'C',limit:100000,closing:25,due:5};assert.equal(F.invoiceDate('2025-01-24',c),'2025-02-05');assert.equal(F.invoiceDate('2025-01-26',c),'2025-03-05')});
test('transferência não altera saldo consolidado nem receitas/despesas',()=>{const d=F.blank();d.accounts=[{id:'a',name:'A',type:'Corrente',opening:10000},{id:'b',name:'B',type:'Corrente',opening:0}];d.tx=[tx({kind:'transfer',destination:'b',amount:3000})];assert.equal(F.accountBalance(d,'a','2025-02-01'),7000);assert.equal(F.accountBalance(d,'b','2025-02-01'),3000);assert.equal(F.summary(d,'2025-01').expense,0)});
test('fatura não duplica despesa nem retira caixa antes de pagar',()=>{const d=F.blank();d.accounts=[{id:'a',name:'A',type:'Corrente',opening:20000}];d.tx=[tx({account:'',card:'c',invoice:'2025-01',amount:7000})];assert.equal(F.accountBalance(d,'a','2025-02-01'),20000);assert.equal(F.invoice(d,'c','2025-01'),7000);d.tx.push(tx({kind:'card_payment',card:'c',invoice:'2025-01',amount:7000}));assert.equal(F.invoice(d,'c','2025-01'),0);assert.equal(F.accountBalance(d,'a','2025-02-01'),13000);assert.equal(F.summary(d,'2025-01').expense,7000)});
test('recorrência mensal é idempotente e mantém dia-base',()=>{const d=F.blank();d.rules=[{id:'r',name:'Aluguel',kind:'expense',amount:80000,category:'Moradia',account:'a',next:'2025-01-31',day:31,active:true}];const n=F.materialize(d,'2025-03-31');assert.deepEqual(n.tx.map(t=>t.date),['2025-01-31','2025-02-28','2025-03-31']);assert.equal(F.materialize(n,'2025-03-31'),n)});
test('CSV aceita decimal brasileiro e OFX aceita identificador',()=>{let a=F.parseStatement('data;descrição;valor\n01/01/2025;Mercado;-12,35','a');assert.equal(a[0].amount,1235);assert.equal(a[0].kind,'expense');assert.equal(a[0].category,'Alimentação');let b=F.parseStatement('<OFX><STMTTRN><DTPOSTED>20250101<TRNAMT>20.50<FITID>ab1<MEMO>Salario</STMTTRN></OFX>','a');assert.equal(b[0].amount,2050);assert.equal(b[0].source,'ab1');assert.ok(F.duplicate(b[0],b))});
test('dados fictícios e orçamento calculado',()=>{const d=F.demo();assert.ok(d.tx.length);assert.equal(F.categorySpend(d,F.month(),'Alimentação'),43890);assert.ok(Number.isFinite(F.totalBalance(d)))});

const rule=(over:Partial<F.Rule>={}):F.Rule=>({id:'r',name:'Mensalidade exemplo',kind:'expense',amount:12345,category:'Outros',account:'a',next:'2027-01-10',day:10,active:true,...over});
test('reconhece recorrência semelhante mesmo com acentos, espaços e valor diferente',()=>{
  const d=F.blank();d.rules=[rule()];
  assert.equal(F.matchingRules(d,{name:' MENSALIDADE  exêmplo ',kind:'expense',account:'a'}).length,1);
  assert.equal(F.matchingRules(d,{name:'Mensalidade exemplo',kind:'expense',account:'b'}).length,0);
  assert.equal(F.matchingRules(d,{name:'Mensalidade exemplo',kind:'income',account:'a'}).length,0);
  assert.equal(F.matchingRules(d,rule(),'r').length,0);
});
test('recorrência não gera outro lançamento quando a série já tem uma parcela no mês',()=>{
  const d=F.blank();d.rules=[rule()];d.tx=[tx({id:'paid',series:'r',date:'2027-01-05',paid:true})];
  const n=F.materialize(d,'2027-03-31');
  assert.deepEqual(n.tx.map(t=>t.date),['2027-01-05','2027-02-10','2027-03-10']);
  assert.equal(n.tx.filter(t=>!t.paid).length,2);
  assert.equal(F.materialize(n,'2027-03-31'),n);
});
test('editar regra preserva vencidas, pagas e outras séries; atualiza apenas futuras pendentes',()=>{
  const d=F.blank();d.rules=[rule()];d.tx=[
    tx({id:'old',series:'r',date:'2026-12-10',paid:false}),
    tx({id:'paid',series:'r',date:'2027-01-10',paid:true,amount:12345}),
    tx({id:'replace',series:'r',date:'2027-02-10',paid:false}),
    tx({id:'other',series:'other',date:'2027-02-10',paid:false})];
  const result=F.reviseRecurring(d,rule({amount:80000,next:'2027-01-20'}),'2027-01-20','2026-12-23','2027-03-31');
  assert.deepEqual(result.tx.filter(t=>t.series==='r').map(t=>[t.date,t.paid]),[['2026-12-10',false],['2027-01-10',true],['2027-02-20',false],['2027-03-20',false]]);
  assert.equal(result.tx.find(t=>t.date==='2027-02-20')?.amount,80000);
  assert.equal(result.tx.find(t=>t.id==='other')?.id,'other');
  assert.equal(result.rules.length,1);
  assert.throws(()=>F.reviseRecurring(d,rule(),'2026-12-01','2026-12-23'));
});
test('parcelas vinculadas não duplicam despesas; confirmações reduzem apenas o total contratado restante',()=>{
  const d=F.blank();d.rules=[rule()];
  const linked=F.saveDebtLink(d,{id:'debt',name:'Dívida fictícia',balance:null,rate:null,payment:12345,due:'2027-01-10',ruleId:'r',firstMonth:'2027-01',installments:15},'2026-12-23');
  assert.equal(linked.rules[0].endMonth,'2028-03');
  assert.equal(linked.tx.length,0);
  const withRows=F.materialize(linked,'2027-11-30');
  const before=F.debtProgress(withRows,withRows.debts[0])!;
  assert.equal(before.remaining,15);assert.equal(before.remainingTotal,185175);
  const paid={...withRows,tx:withRows.tx.map(t=>t.date==='2027-01-10'?{...t,paid:true}:t)};
  const after=F.debtProgress(paid,paid.debts[0])!;
  assert.equal(after.remaining,14);assert.equal(after.remainingTotal,172830);assert.equal(after.next,'2027-02-10');
  assert.equal(paid.debts[0].balance,null);
  assert.equal(F.summary(paid,'2027-01').expense,12345);
  assert.equal(F.debtProgress(withRows,withRows.debts[0])?.remaining,15);
  const end=F.materialize(paid,'2031-12-31');
  assert.equal(end.tx.length,15);assert.equal(end.tx.at(-1)?.date,'2028-03-10');
  assert.throws(()=>F.saveDebtLink(linked,{...linked.debts[0],id:'other'}));
});
test('preferência de início não impede a navegação nem define data retroativa',()=>{
  const d={...F.blank(),planningStart:'2027-01'};
  assert.equal(F.planningMonth(d,'2026-12'),'2027-01');
  assert.equal(F.planningDate(d,'2026-12-23'),'2027-01-01');
  assert.equal(F.planningMonth(d,'2027-02'),'2027-02');
  assert.equal(F.planningDate(d,'2027-02-09'),'2027-02-09');
});
test('compra parcelada vinculada contabiliza pagamentos históricos sem duplicar transações',()=>{
  const d=F.blank();
  d.tx=Array.from({length:4},(_,i)=>tx({id:'purchase-'+i,series:'purchase',name:'Compra exemplo ('+(i+3)+'/6)',amount:12500,date:F.shiftMonth('2027-01-18',i),paid:false}));
  const debt:F.Debt={id:'purchase-debt',name:'Compra exemplo',balance:null,payment:12500,rate:0,due:'2027-01-18',seriesId:'purchase',firstMonth:'2027-01',installments:6,paidBefore:2};
  const linked=F.saveDebtLink(d,debt,'2026-12-23');
  assert.equal(linked.tx,d.tx);
  const progress=F.debtProgress(linked,debt)!;
  assert.equal(progress.paid,2);assert.equal(progress.remaining,4);assert.equal(progress.remainingTotal,50000);assert.equal(progress.end,'2027-04');assert.equal(progress.next,'2027-01-18');assert.equal(progress.missing,0);
  const payment={...linked,tx:linked.tx.map(t=>t.id==='purchase-0'?{...t,paid:true}:t)};
  assert.equal(F.debtProgress(payment,debt)?.remainingTotal,37500);
  assert.equal(F.summary(payment,'2027-01').expense,12500);
});
test('editar dívida recorrente preserva parcelas confirmadas anteriores ao mês inicial',()=>{
  const d=F.blank();d.rules=[rule()];
  const debt:F.Debt={id:'sample-debt',name:'Dívida teste',balance:null,payment:12345,rate:null,due:'2027-01-10',ruleId:'r',firstMonth:'2027-01',installments:16,paidBefore:1};
  const linked=F.saveDebtLink(d,debt,'2026-12-23');
  assert.equal(linked.rules[0].endMonth,'2028-03');
  const p=F.debtProgress(linked,debt)!;
  assert.equal(p.paid,1);assert.equal(p.remaining,15);assert.equal(p.remainingTotal,185175);
  const revised=F.saveDebtLink(linked,{...debt,name:'Dívida atualizada'},'2026-12-23');
  assert.equal(revised.debts[0].paidBefore,1);assert.equal(revised.rules[0].endMonth,'2028-03');
});
test('recorrências no cartão geram parcelas pendentes com fatura correta e sem duplicar',()=>{
  const d=F.blank();d.accounts=[{id:'a',name:'Conta',type:'Corrente',opening:50000}];
  d.cards=[{id:'c',name:'Cartão exemplo',limit:100000,closing:5,due:15},{id:'d',name:'Outro cartão',limit:100000,closing:5,due:15}];
  const recurring=rule({name:'Assinatura exemplo',amount:1500,account:'',card:'c',next:'2027-01-15',day:15});
  d.rules=[recurring];
  const n=F.materialize(d,'2027-02-28');
  assert.equal(n.tx.length,2);
  assert.deepEqual(n.tx.map(t=>[t.date,t.invoice,t.card,t.account,t.paid]),[['2027-01-15','2027-01','c','',false],['2027-02-15','2027-02','c','',false]]);
  assert.equal(F.invoice(n,'c','2027-01'),1500);
  assert.equal(F.summary(n,'2027-01').expense,0);
  assert.equal(F.summary(n,'2027-01').plannedExpense,1500);
  assert.equal(F.accountBalance(n,'a','2027-02-20'),50000);
  assert.equal(F.materialize(n,'2027-02-28'),n);
  assert.equal(F.matchingRules(d,{...recurring,card:'d'}).length,0);
  assert.equal(F.matchingRules(d,recurring).length,1);
});
test('pagamento integral confirma despesas de uma fatura mas registra saída de caixa só uma vez',()=>{
  const d=F.blank();d.accounts=[{id:'a',name:'Conta',type:'Corrente',opening:50000}];
  const c={id:'c',name:'Cartão teste',limit:100000,closing:5,due:15};d.cards=[c];
  d.tx=[tx({id:'c1',amount:1500,account:'',card:'c',invoice:'2027-01',date:'2027-01-15',paid:false}),tx({id:'c2',amount:2500,account:'',card:'c',invoice:'2027-01',date:'2027-01-15',paid:false})];
  const partial=F.registerCardPayment(d,c,'2027-01','a',1000,'2027-01-15');
  assert.equal(F.invoice(partial,'c','2027-01'),3000);
  assert.equal(F.summary(partial,'2027-01').expense,0);
  const final=F.registerCardPayment(partial,c,'2027-01','a',3000,'2027-01-15');
  assert.equal(F.invoice(final,'c','2027-01'),0);
  assert.equal(F.accountBalance(final,'a','2027-01-15'),46000);
  assert.equal(F.summary(final,'2027-01').expense,4000);
  assert.equal(F.summary(final,'2027-01').plannedExpense,4000);
  assert.throws(()=>F.registerCardPayment(final,c,'2027-01','a',1,'2027-01-15'));
});
test('dívida de compra no cartão mantém vínculo e só é quitada com pagamento integral da fatura',()=>{
  const d=F.blank();d.accounts=[{id:'a',name:'Conta',type:'Corrente',opening:50000}];
  const c={id:'card',name:'Cartão fictício',limit:100000,closing:5,due:15};d.cards=[c];
  d.tx=[tx({id:'charge',name:'Compra exemplo',series:'purchase-card',amount:18000,date:'2027-01-15',invoice:'2027-01',card:c.id,account:'',paid:true})];
  const debt:F.Debt={id:'debt-card',name:'Compra exemplo',balance:null,payment:18000,rate:null,due:'2027-01-15',seriesId:'purchase-card',firstMonth:'2027-01',installments:1};
  const linked=F.saveDebtLink(d,debt,'2026-12-23');
  assert.equal(linked.tx.length,1);
  assert.equal(F.installmentSeries(linked)[0].id,'purchase-card');
  assert.equal(F.debtProgress(linked,debt)?.remainingTotal,18000);
  const paid=F.registerCardPayment(linked,c,'2027-01','a',18000,'2027-01-15');
  assert.equal(F.debtProgress(paid,debt)?.remaining,0);
  assert.equal(F.debtProgress(paid,debt)?.remainingTotal,0);
  assert.equal(F.summary(paid,'2027-01').expense,18000);
  assert.equal(F.accountBalance(paid,'a','2027-01-15'),32000);
});
test('patrimônio financeiro calcula compras parceladas dinamicamente e não desconta dívida do cartão duas vezes',()=>{
  const d=F.blank();d.accounts=[{id:'a',name:'Conta',type:'Corrente',opening:300000}];
  const c={id:'c',name:'Cartão exemplo',limit:100000,closing:5,due:15};d.cards=[c];
  d.tx=[
    tx({id:'purchase',series:'bank-purchase',amount:20000,date:'2027-01-15',paid:false}),
    tx({id:'card-purchase',series:'card-purchase',amount:18000,date:'2027-01-15',invoice:'2027-01',card:'c',account:'',paid:false})
  ];
  d.debts=[
    {id:'loan',name:'Empréstimo exemplo',balance:120000,payment:10000,rate:1,due:'2027-01-20'},
    {id:'bank',name:'Compra exemplo',balance:null,balanceMode:'installments',payment:20000,rate:null,due:'2027-01-15',seriesId:'bank-purchase',firstMonth:'2027-01',installments:1},
    {id:'card-debt',name:'Compra cartão',balance:null,balanceMode:'installments',payment:18000,rate:null,due:'2027-01-15',seriesId:'card-purchase',firstMonth:'2027-01',installments:1}
  ];
  assert.equal(F.debtBalance(d,d.debts[1]),20000);
  assert.equal(F.debtBalance(d,d.debts[2]),18000);
  assert.equal(F.netFinancialWorth(d),142000);
  const paid=F.registerCardPayment(d,c,'2027-01','a',18000,'2027-01-15');
  assert.equal(F.debtBalance(paid,paid.debts[2]),0);
  assert.equal(F.invoice(paid,c.id),0);
  const unknown={...d,debts:d.debts.map(x=>x.id==='loan'?{...x,balance:null}:x)};
  assert.equal(F.netFinancialWorth(unknown),null);
});

test('primeira fatura escolhida manualmente começa em dezembro e continua em janeiro',()=>{
  const card={id:'c',name:'Cartão',limit:200000,closing:20,due:15};
  const rows=F.installments(tx({amount:20000,date:'2026-12-28',card:card.id,account:'',paid:true}),2,card,'2026-12');
  assert.deepEqual(rows.map(t=>[t.date,t.invoice,t.amount,t.paid]),[['2026-12-15','2026-12',10000,true],['2027-01-15','2027-01',10000,false]]);
  assert.throws(()=>F.installments(tx(),2,card,'2026-13'));
});
test('pagamento real de uma parcela já confirmada baixa R$ 100 do saldo e da fatura uma única vez',()=>{
  const d=F.blank();d.accounts=[{id:'a',name:'Conta',type:'Corrente',opening:50000}];d.cards=[{id:'c',name:'Cartão',limit:200000,closing:5,due:15}];
  d.tx=[tx({id:'tenis-1',name:'Tênis (1/2)',amount:10000,date:'2026-12-15',invoice:'2026-12',card:'c',account:'',paid:true,series:'tenis'}),tx({id:'tenis-2',name:'Tênis (2/2)',amount:10000,date:'2027-01-15',invoice:'2027-01',card:'c',account:'',paid:false,series:'tenis'}),tx({id:'outra',amount:20000,date:'2026-12-15',invoice:'2026-12',card:'c',account:'',paid:false})];
  assert.equal(F.accountBalance(d,'a','2026-12-28'),50000);
  const paid=F.registerCardItemPayment(d,'tenis-1','a','2026-12-28','2026-12-28');
  assert.equal(F.accountBalance(paid,'a','2026-12-28'),40000);assert.equal(F.invoice(paid,'c','2026-12'),20000);assert.equal(F.invoice(paid,'c','2027-01'),10000);
  assert.equal(F.summary(paid,'2026-12').expense,10000);assert.ok(F.hasItemPayment(paid,'tenis-1'));assert.equal(paid.tx.find(t=>t.id==='tenis-2')?.paid,false);
  assert.throws(()=>F.registerCardItemPayment(paid,'tenis-1','a','2026-12-28','2026-12-28'));
  assert.throws(()=>F.registerCardItemPayment(d,'tenis-1','a','2027-01-01','2026-12-28'));
  const rest=F.registerCardPayment(paid,d.cards[0],'2026-12','a',20000,'2026-12-28');assert.equal(F.accountBalance(rest,'a','2026-12-28'),20000);assert.equal(F.invoice(rest,'c','2026-12'),0);assert.equal(F.summary(rest,'2026-12').expense,30000);
  const undo=F.removeCardItemPayment(paid,paid.tx.at(-1)!.id);assert.equal(F.accountBalance(undo,'a','2026-12-28'),50000);assert.equal(F.invoice(undo,'c','2026-12'),30000);
});

import {reportTotals,reportHtml} from './export';
test('relatório mensal inclui totais completos, pendências e saldo previsto sem duplicar faturas',()=>{
  const d=F.blank();d.tx=[tx({name:'Receita do mês',kind:'income',amount:168000,date:'2027-01-05',paid:false}),tx({name:'Compra no cartão',amount:10000,card:'c',invoice:'2027-01',date:'2027-01-15',paid:true}),tx({name:'Pagamento da fatura',kind:'card_payment',amount:10000,card:'c',invoice:'2027-01',date:'2027-01-15',paid:true}),tx({name:'Despesa pendente',amount:270551,date:'2027-01-15',paid:false,category:'Compras'}),tx({name:'Outra competência',amount:99999,date:'2027-02-15',paid:false})];
  const r=reportTotals(d,'2027-01');assert.equal(r.plannedIncome,168000);assert.equal(r.plannedExpense,280551);assert.equal(r.plannedResult,-112551);assert.equal(r.pendingIncome,168000);assert.equal(r.pendingExpense,270551);assert.equal(r.expense,10000);assert.equal(r.cardPayments,10000);assert.equal(r.rows.length,4);
  const html=reportHtml(d,'2027-01');assert.ok(html.includes(F.money(280551)));assert.ok(html.includes(F.money(-112551)));assert.match(html,/Resumo do mês/);assert.match(html,/Despesas por categoria/);assert.ok(!html.includes('Outra competência'));
});

test('meta diária usa apenas o caixa disponível e valores a receber e pagar, sem repetir faturas',()=>{
  const d=F.blank();d.accounts=[{id:'a',name:'Conta teste',type:'Corrente',opening:100000}];
  d.cards=[{id:'c',name:'C',limit:500000,closing:20,due:15}];
  d.tx=[
    tx({kind:'income',amount:50000,date:'2027-01-05',paid:false}),
    tx({kind:'income',amount:20000,date:'2027-01-05',paid:true,paidAt:'2026-12-30'}),
    tx({amount:40000,date:'2027-01-10',paid:true,paidAt:'2026-12-30'}),
    tx({amount:150000,date:'2027-01-15',paid:false}),
    tx({account:'',amount:30000,card:'c',invoice:'2027-01',date:'2027-01-15',paid:true}),
    tx({kind:'card_payment',amount:10000,card:'c',invoice:'2027-01',date:'2026-12-30',paid:true}),
    tx({kind:'transfer',account:'a',destination:'a',amount:5000,date:'2026-12-30',paid:true}),
    tx({amount:90000,date:'2027-02-15',paid:false})
  ];
  const jan=F.dailyIncomeTarget(d,'2027-01','all',20,'2026-12-31');
  assert.equal(jan.balance,70000);assert.equal(jan.pendingIncome,50000);assert.equal(jan.pendingExpense,170000);assert.equal(jan.shortfall,50000);
  assert.equal(jan.days,31);assert.equal(jan.dailyGoal,1613);assert.equal(jan.dueGoal,3334);
  const custom=F.dailyIncomeTarget(d,'2027-01','custom',20,'2026-12-31');
  assert.equal(custom.days,20);assert.equal(custom.dailyGoal,2500);assert.equal(custom.dueGoal,null);
  assert.equal(F.dailyIncomeTarget(d,'2027-01','weekdays',20,'2026-12-31').days,21);
  assert.equal(F.dailyIncomeTarget(d,'2027-02','all',20,'2026-12-31').shortfall,20000);
  const after=F.confirmCashTx(d,d.tx[3].id,'2026-12-31','2026-12-31');
  const updated=F.dailyIncomeTarget(after,'2027-01','all',20,'2026-12-31');
  assert.equal(updated.pendingExpense,20000);assert.equal(updated.balance,-80000);assert.equal(updated.shortfall,jan.shortfall);
});
test('meta diária conta dias restantes, inclusive hoje, e respeita meses encerrados',()=>{
  const d=F.blank();d.tx=[tx({amount:10001,date:'2027-01-30',paid:false})];
  const current=F.dailyIncomeTarget(d,'2027-01','all',20,'2027-01-30');
  assert.equal(current.remainingDays,2);assert.equal(current.days,2);assert.equal(current.dailyGoal,5001);assert.equal(current.dueGoal,10001);
  const custom=F.dailyIncomeTarget(d,'2027-01','custom',31,'2027-01-30');
  assert.equal(custom.days,2);assert.equal(custom.dailyGoal,5001);assert.equal(custom.dueGoal,null);
  const weekend=F.dailyIncomeTarget(d,'2027-01','weekdays',20,'2027-01-30');
  assert.equal(weekend.days,0);assert.equal(weekend.dailyGoal,null);assert.equal(weekend.urgentShortfall,10001);
  assert.equal(F.dailyIncomeTarget(d,'2027-01','custom',0,'2027-01-30').dailyGoal,null);
  const historical=F.dailyIncomeTarget(d,'2027-01','all',20,'2027-02-01');
  assert.equal(historical.days,0);assert.equal(historical.dailyGoal,null);assert.equal(historical.dueGoal,null);
  assert.equal(F.dailyIncomeTarget(d,'2028-02','all',20,'2028-02-01').remainingDays,29);
});
test('meta média pode ser zero e ainda exigir dinheiro antes de uma receita futura',()=>{
  const d=F.blank();d.accounts=[{id:'a',name:'Conta',type:'Corrente',opening:3000}];
  d.tx=[tx({kind:'income',amount:20000,date:'2027-01-20',paid:false}),tx({amount:15000,date:'2027-01-10',paid:false})];
  const goal=F.dailyIncomeTarget(d,'2027-01','all',20,'2026-12-31');
  assert.equal(goal.shortfall,0);assert.equal(goal.dailyGoal,0);assert.equal(goal.dueGoal,1200);
});
test('fatura futura paga antecipadamente não reaparece na meta',()=>{
  const d=F.blank();d.accounts=[{id:'a',name:'Conta',type:'Corrente',opening:40000}];d.cards=[{id:'c',name:'Cartão',limit:200000,closing:20,due:5}];
  d.tx=[tx({id:'c1',card:'c',account:'',invoice:'2027-01',date:'2027-01-05',amount:15000,paid:false})];
  const paid=F.registerCardItemPayment(d,'c1','a','2026-12-31','2026-12-31');
  const goal=F.dailyIncomeTarget(paid,'2027-01','all',20,'2026-12-31');
  assert.equal(goal.balance,25000);assert.equal(goal.pendingExpense,0);assert.equal(goal.shortfall,0);
});
import {projectTotals,saveProject,parseProjectMoney,validateProject} from './projectBudgets';
import {ProjectBudgets} from './ProjectBudgets';
import {createElement} from 'react';
import {renderToString} from 'react-dom/server';
const fixtureProject={id:'p1',name:'Evento demonstrativo A',date:'2027-07-10',limit:2500000,guests:100,items:[{id:'l1',name:'Local',amount:250000},{id:'l2',name:'Alimentação',amount:800000}]};
test('orçamentos de projetos calculam teto e reserva independente da conta mensal',()=>{
 const d=F.blank();d.accounts=[{id:'a',name:'Conta exemplo',type:'Corrente',opening:500000}];
 const old=F.summary(d,'2027-07'), balance=F.totalBalance(d);
 const n=saveProject(d,fixtureProject);
 assert.deepEqual(projectTotals(fixtureProject),{planned:1050000,remaining:1450000,percent:42});
 assert.deepEqual(F.summary(n,'2027-07'),old);assert.equal(F.totalBalance(n),balance);
 assert.equal(n.tx,d.tx);assert.equal(n.budgets,d.budgets);assert.equal(n.goals,d.goals);
 assert.equal(n.projectBudgets?.length,1);assert.equal(d.projectBudgets,undefined);
 const b=saveProject(n,{...fixtureProject,id:'p2',name:'Evento demonstrativo B',limit:1800000});
 assert.equal(b.projectBudgets?.length,2);assert.equal(F.totalBalance(b),balance);
 const edit=saveProject(b,{...fixtureProject,limit:1000000});
 assert.equal(edit.projectBudgets?.length,2);assert.equal(projectTotals(edit.projectBudgets!.find(p=>p.id==='p1')!).remaining,-50000);
});
test('projeto rejeita duplicidade, datas e valores inválidos; aceita item sem custo',()=>{
 const d=saveProject(F.blank(),fixtureProject);
 assert.throws(()=>saveProject(d,{...fixtureProject,id:'p2',name:' evento DEMONSTRATIVO A '}),/Já existe/);
 assert.throws(()=>validateProject({...fixtureProject,date:'2027-02-30'}),/data/);
 assert.throws(()=>validateProject({...fixtureProject,limit:0}),/teto/);
 assert.throws(()=>validateProject({...fixtureProject,items:[{id:'l1',name:'X',amount:-1}]}),/Confira/);
 assert.throws(()=>validateProject({...fixtureProject,items:[{id:'a',name:'Local',amount:0},{id:'b',name:'local',amount:50}]}),/repetidos/);
 assert.equal(parseProjectMoney('0'),0);assert.equal(parseProjectMoney('123,45'),12345);
 assert.throws(()=>parseProjectMoney('1,005'),/duas/);assert.throws(()=>parseProjectMoney('1.000,00'),/duas/);
});
test('a aba de orçamento renderiza cenários separados e respeita ocultação de valores',()=>{
 const d=saveProject(saveProject(F.blank(),fixtureProject),{...fixtureProject,id:'p2',name:'Evento demonstrativo B',limit:1800000});
 const show=(c:number)=>F.money(c);
 const props={data:d,commit:async()=>{},show};
 const html=renderToString(createElement(ProjectBudgets,props));
 assert.match(html,/Evento demonstrativo A/);assert.match(html,/Evento demonstrativo B/);assert.match(html,/Reserva disponível/);assert.match(html,/Ver despesas detalhadas/);assert.match(html,/Novo projeto/);
 const masked=renderToString(createElement(ProjectBudgets,{...props,show:()=> '••••••'}));
 assert.doesNotMatch(masked,/R\$|25\.000|18\.000/);
});

test('baixas antecipadas alteram o saldo na data efetiva, sem mudar vencimentos ou projetar duas vezes',()=>{
  const d=F.blank();d.accounts=[{id:'a',name:'Conta teste',type:'Corrente',opening:200000}];
  d.tx=[tx({id:'a1',amount:80000,date:'2027-01-10',paid:false}),tx({id:'a2',amount:10000,date:'2027-01-11',paid:false}),tx({id:'later',amount:1000,date:'2027-02-10',paid:false})];
  const n=F.confirmCashTx(F.confirmCashTx(d,'a1','2026-12-31','2026-12-31'),'a2','2026-12-31','2026-12-31');
  assert.equal(F.accountBalance(n,'a','2026-12-30'),200000);
  assert.equal(F.accountBalance(n,'a','2026-12-31'),110000);
  assert.equal(F.accountBalance(n,'a','2027-01-10'),110000);
  assert.equal(n.tx[0].date,'2027-01-10');assert.equal(n.tx[0].paidAt,'2026-12-31');
  assert.equal(n.tx.length,d.tx.length);assert.equal(n.tx[2],d.tx[2]);
  assert.equal(F.summary(n,'2027-01').expense,90000);assert.equal(F.summary(n,'2026-12').expense,0);
  assert.equal(F.projection(n,'2027-01','2026-12-31')[0].balance,110000);
  assert.equal(F.projection(n,'2027-01','2026-12-31')[1].balance,109000);
  const undo=F.unconfirmCashTx(n,'a1');assert.equal(undo.tx[0].paidAt,undefined);assert.equal(F.totalBalance(undo,'2026-12-31'),190000);
  assert.throws(()=>F.confirmCashTx(d,'a1','2027-01-01','2026-12-31'),/data/);
  assert.throws(()=>F.confirmCashTx(d,'a1','2026-02-30','2026-12-31'),/data/);
});
test('parcelas seguintes não herdam data de baixa e fatura não é descontada duas vezes',()=>{
  const rows=F.installments(tx({date:'2027-01-10',paidAt:'2026-12-31',amount:10000}),2);
  assert.equal(rows[0].paidAt,'2026-12-31');assert.equal(rows[1].paidAt,undefined);assert.equal(rows[1].paid,false);
  const d=F.blank();d.accounts=[{id:'a',name:'A',type:'Corrente',opening:100000}];
  d.cards=[{id:'c',name:'C',limit:300000,closing:20,due:5}];
  d.tx=[tx({id:'c1',name:'Item',account:'',card:'c',invoice:'2027-01',date:'2027-01-05',paid:false,amount:20000})];
  const paid=F.registerCardItemPayment(d,'c1','a','2026-12-31','2026-12-31');
  assert.equal(F.totalBalance(paid,'2026-12-31'),80000);assert.equal(F.totalBalance(paid,'2027-01-05'),80000);
  assert.equal(F.projection(paid,'2027-01','2026-12-31')[0].balance,80000);
  assert.throws(()=>F.confirmCashTx(paid,'c1','2026-12-31','2026-12-31'),/bancário/);
});

import {DailyIncomeTarget} from './DailyIncomeTarget';
test('meta diária renderiza saldo, pendências e meta por vencimento sem revelar valores ocultos',()=>{
 const d=F.blank();d.accounts=[{id:'a',name:'Conta',type:'Corrente',opening:25000}];
 d.tx=[tx({date:'2027-01-10',amount:50000,paid:false})];
 const props={data:d,m:'2027-01',current:'2026-12-31',show:F.money};
 const html=renderToString(createElement(DailyIncomeTarget,props));
 assert.match(html,/Saldo disponível hoje/);assert.match(html,/Despesas em aberto/);assert.match(html,/Meta por dia para os vencimentos/);
 assert.ok(html.includes(F.money(2500)));
 const masked=renderToString(createElement(DailyIncomeTarget,{...props,show:()=> '••••••'}));
 assert.doesNotMatch(masked,/R\$|250,00|500,00/);
 const past=renderToString(createElement(DailyIncomeTarget,{...props,current:'2027-02-01'}));
 assert.match(past,/Mês encerrado/);assert.doesNotMatch(past,/Saldo disponível hoje/);
});
