import type {ProjectBudget} from './projectBudgets';
export type Kind='income'|'expense'|'transfer'|'card_payment';
export type Account={id:string;name:string;type:string;opening:number};
export type Card={id:string;name:string;limit:number;closing:number;due:number};
export type Tx={id:string;name:string;kind:Kind;amount:number;date:string;category:string;account:string;destination?:string;card?:string;invoice?:string;paid:boolean;paidAt?:string;series?:string;source?:string;paymentFor?:string};
export type Rule={id:string;name:string;kind:'income'|'expense';amount:number;category:string;account:string;card?:string;next:string;day:number;active:boolean;endMonth?:string};
export type Budget={id:string;category:string;month:string;limit:number};
export type Goal={id:string;name:string;target:number;saved:number;deadline:string};
export type Debt={id:string;name:string;balance:number|null;balanceMode?:'manual'|'installments';balanceAsOf?:string;payment:number;rate:number|null;due:string;ruleId?:string;seriesId?:string;firstMonth?:string;installments?:number;paidBefore?:number};
export type Investment={id:string;name:string;type:string;contributed:number;value:number};
export type Data={schema:1;planningStart?:string;projectBudgets?:ProjectBudget[];accounts:Account[];cards:Card[];tx:Tx[];rules:Rule[];budgets:Budget[];goals:Goal[];debts:Debt[];investments:Investment[];categories:string[]};
export const id=()=>crypto.randomUUID();
export const money=(c:number)=> (c/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
export const cents=(s:string|number)=>Math.round(Number(String(s).replace(',','.'))*100);
export const today=()=>{const d=new Date();return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
export const month=(date=today())=>date.slice(0,7);
export const dateLabel=(d:string)=>d.split('-').reverse().join('/');
export const shiftMonth=(date:string,n:number,day=Number(date.slice(8,10))||1)=>{const [y,m]=date.split('-').map(Number);const a=new Date(Date.UTC(y,m-1+n,1));const max=new Date(Date.UTC(a.getUTCFullYear(),a.getUTCMonth()+1,0)).getUTCDate();return a.toISOString().slice(0,7)+'-'+String(Math.min(day,max)).padStart(2,'0')};
export const categories=['Salário','Renda extra','Moradia','Alimentação','Transporte','Saúde','Educação','Lazer','Compras','Assinaturas','Outros'];
export const blank=():Data=>({schema:1,accounts:[],cards:[],tx:[],rules:[],budgets:[],goals:[],debts:[],investments:[],categories:[...categories]});
export function invoiceDate(purchase:string,card:Card){let d=Number(purchase.slice(8,10));let offset=(d>card.closing?1:0)+(card.due<=card.closing?1:0);return shiftMonth(purchase,offset,card.due)}
export function installments(tx:Tx, count:number, card?:Card, firstInvoiceMonth?:string):Tx[]{if(!Number.isInteger(count)||count<1||count>120||tx.amount<count)throw Error('Parcelamento inválido');if(firstInvoiceMonth&&!validMonth(firstInvoiceMonth))throw Error('Mês da primeira fatura inválido.');const series=id();return Array.from({length:count},(_,i)=>{const date=card?shiftMonth(firstInvoiceMonth?firstInvoiceMonth+'-01':invoiceDate(tx.date,card),i,card.due):shiftMonth(tx.date,i);return {...tx,id:id(),series:count>1?series:undefined,name:count>1?tx.name+' ('+(i+1)+'/'+count+')':tx.name,amount:Math.floor(tx.amount/count)+(i<tx.amount%count?1:0),date,invoice:card?month(date):undefined,paid:i===0?tx.paid:false,paidAt:i===0&&tx.paid&&!card?tx.paidAt:undefined}})}
export const validMonth=(m:string)=>/^\d{4}-(0[1-9]|1[0-2])$/.test(m);
export const planningMonth=(d:Data,now=month())=>d.planningStart&&validMonth(d.planningStart)&&d.planningStart>now?d.planningStart:now;
export const planningDate=(d:Data,now=today())=>month(now)<planningMonth(d,month(now))?planningMonth(d,month(now))+'-01':now;
export const normalizedName=(name:string)=>name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ').toLowerCase();
export function matchingRules(data:Data,rule:Pick<Rule,'name'|'kind'|'account'|'card'>,exclude?:string){return data.rules.filter(r=>r.id!==exclude&&r.account===rule.account&&(r.card||'')===(rule.card||'')&&r.kind===rule.kind&&normalizedName(r.name)===normalizedName(rule.name))}
export function materialize(data:Data,until=shiftMonth(planningDate(data),11,31)):Data{
  let changed=false;const tx=[...data.tx];
  const rules=data.rules.map(r=>{let next=r.next;if(!r.active||r.card&&!data.cards.some(c=>c.id===r.card))return r;let steps=0;
    while(next<=until&&(!r.endMonth||month(next)<=r.endMonth)&&steps++<240){
      if(!tx.some(t=>t.series===r.id&&month(t.date)===month(next))){
        tx.push({id:id(),name:r.name,kind:r.kind,amount:r.amount,date:next,category:r.category,account:r.card?'':r.account,card:r.card,invoice:r.card?month(next):undefined,paid:false,series:r.id});
      }
      next=shiftMonth(next,1,r.day);changed=true;
    }
    return next===r.next?r:{...r,next};
  });return changed?{...data,tx,rules}:data;
}
export function reviseRecurring(data:Data,rule:Rule,effectiveDate:string,now=today(),until=shiftMonth(planningDate(data,now),11,31)):Data{
  const previous=data.rules.find(r=>r.id===rule.id);
  if(!previous)throw Error('Recorrência não encontrada.');
  if(effectiveDate<now)throw Error('A alteração deve começar hoje ou em uma data futura.');
  if(previous.endMonth&&month(effectiveDate)>previous.endMonth)throw Error('O novo vencimento ultrapassa o fim das parcelas. Edite a dívida primeiro.');
  if(matchingRules(data,rule,rule.id).length)throw Error('Já existe outra recorrência semelhante. Edite a regra existente.');
  const effectiveMonth=month(effectiveDate);
  // Keep paid records, overdue records, and all other series. A paid occurrence
  // for the same month prevents another charge even if the due day changes.
  const tx=data.tx.filter(t=>t.series!==rule.id||t.paid||t.date<now||month(t.date)<effectiveMonth);
  const revised={...rule,next:effectiveDate,day:Number(effectiveDate.slice(8,10)),endMonth:previous.endMonth};
  return materialize({...data,tx,rules:data.rules.map(r=>r.id===rule.id?revised:r)},until);
}
export const ruleClosingMonth=(firstMonth:string,count:number)=>month(shiftMonth(firstMonth+'-01',count-1));
export function debtProgress(data:Data,debt:Debt){
  const rule=data.rules.find(r=>r.id===debt.ruleId);
  const series=rule?.id??debt.seriesId;
  if(!series||!debt.firstMonth||!validMonth(debt.firstMonth)||!debt.installments)return null;
  const paidBefore=debt.paidBefore??0;
  const tracked=debt.installments-paidBefore;
  if(tracked<0)return null;
  const end=tracked?ruleClosingMonth(debt.firstMonth,tracked):debt.firstMonth;
  const rowList=data.tx.filter(t=>t.series===series&&month(t.date)>=debt.firstMonth!&&month(t.date)<=end);
  const settled=(t:Tx)=>t.card?hasItemPayment(data,t.id)||t.paid&&invoice(data,t.card,t.invoice??month(t.date))===0:t.paid;
  const paid=new Set(rowList.filter(settled).map(t=>month(t.date)));
  let remainingTotal=0;let next:string|undefined;let missing=0;
  const payment=rule?.amount??debt.payment;
  for(let i=0;i<tracked;i++){
    const m=month(shiftMonth(debt.firstMonth+'-01',i));if(paid.has(m))continue;
    const pending=rowList.find(t=>!settled(t)&&month(t.date)===m);
    remainingTotal+=pending?.amount??payment;
    if(!pending&&!rule)missing++;
    if(!next)next=pending?.date??shiftMonth(m+'-01',0,rule?.day??Number(debt.due.slice(8,10)));
  }
  return {paid:paidBefore+paid.size,remaining:tracked-paid.size,remainingTotal,next,end,monthlyPayment:payment,missing};
}
// The bank payoff balance and the sum of contracted installments are distinct.
export function debtBalance(data:Data,debt:Debt):number|null{
  if(debt.balanceMode!=='installments')return debt.balance;
  if(!debt.seriesId)return null;
  const progress=debtProgress(data,debt);
  return progress&&progress.missing===0?progress.remainingTotal:null;
}
export function netFinancialWorth(data:Data):number|null{
  let liabilities=0;
  for(const debt of data.debts){
    const balance=debtBalance(data,debt);if(balance===null)return null;
    if(debt.balanceMode==='installments'&&debt.seriesId){
      const rows=data.tx.filter(t=>t.series===debt.seriesId&&t.kind==='expense');
      // Credit-card liabilities are already included in the invoice totals.
      // For a mixed purchase, do not guess how its balance is allocated.
      const cards=rows.filter(t=>!!t.card);
      if(cards.length&&cards.length!==rows.length)return null;
      if(cards.length===rows.length&&rows.length>0)continue;
    }
    liabilities+=balance;
  }
  return totalBalance(data)+data.investments.reduce((a,x)=>a+x.value,0)-liabilities-data.cards.reduce((a,x)=>a+invoice(data,x.id),0);
}
export function installmentSeries(data:Data){
  const map=new Map<string,Tx[]>();
  for(const t of data.tx){
    if(!t.series||t.kind!=='expense'||data.rules.some(r=>r.id===t.series))continue;
    map.set(t.series,[...(map.get(t.series)??[]),t]);
  }
  return [...map.entries()].map(([id,rows])=>({id,rows:rows.sort((a,b)=>a.date.localeCompare(b.date)),name:rows[0].name.replace(/\s*\(\d+\/\d+\)$/,'')}));
}
export function saveDebtLink(data:Data,debt:Debt,now=today()):Data{
  if(debt.balanceMode==='installments'&&!debt.seriesId)throw Error('O saldo automático exige uma compra parcelada vinculada.');
  if(!debt.ruleId&&!debt.seriesId)return {...data,debts:[...data.debts.filter(d=>d.id!==debt.id),debt]};
  if(debt.ruleId&&debt.seriesId)throw Error('Escolha apenas um vínculo.');
  const rule=data.rules.find(r=>r.id===debt.ruleId);
  const series=installmentSeries(data).find(s=>s.id===debt.seriesId);
  if(debt.ruleId&&(!rule||rule.kind!=='expense'||rule.card)||debt.seriesId&&!series)throw Error('Selecione uma recorrência ou série de parcelas existente.');
  if(data.debts.some(d=>d.id!==debt.id&&(debt.ruleId&&d.ruleId===debt.ruleId||debt.seriesId&&d.seriesId===debt.seriesId)))throw Error('Este vínculo já pertence a outra dívida.');
  if(!debt.firstMonth||!validMonth(debt.firstMonth)||!Number.isInteger(debt.installments)||debt.installments!<1||debt.installments!>600)throw Error('Informe o primeiro mês e a quantidade total de parcelas.');
  const prior=debt.paidBefore??0;
  if(!Number.isInteger(prior)||prior<0||prior>=debt.installments!)throw Error('Quantidade de parcelas pagas antes do acompanhamento inválida.');
  const endMonth=ruleClosingMonth(debt.firstMonth,debt.installments!-prior);
  // A purchase series already has its own finite transactions. Linking it
  // never creates, removes or duplicates any of them.
  if(series)return {...data,debts:[...data.debts.filter(d=>d.id!==debt.id),debt]};
  const tx=data.tx.filter(t=>t.series!==rule!.id||t.paid||t.date<now||month(t.date)<=endMonth);
  return {...data,tx,rules:data.rules.map(r=>r.id===rule!.id?{...r,endMonth}:r),debts:[...data.debts.filter(d=>d.id!==debt.id),{...debt,payment:rule!.amount}]};
}
// O vencimento continua sendo a competência da parcela; a baixa bancária usa
// a data efetiva. Registros históricos sem data de baixa mantêm a data original.
export const cashDate=(t:Tx)=>t.paid&&!t.card&&t.paidAt?t.paidAt:t.date;
export function validatePaymentDate(date:string,now=today()){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date+'T00:00:00Z'))||new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date||date>now)throw Error('Informe a data real do pagamento ou recebimento, sem data futura.');
  return date;
}
export function confirmCashTx(data:Data,txId:string,date:string,now=today()):Data{
  const row=data.tx.find(t=>t.id===txId);
  if(!row||row.card||row.kind==='card_payment')throw Error('Lançamento bancário não encontrado.');
  if(!data.accounts.some(a=>a.id===row.account))throw Error('Selecione uma conta válida.');
  const paidAt=validatePaymentDate(date,now);
  return {...data,tx:data.tx.map(t=>t.id===txId?{...t,paid:true,paidAt}:t)};
}
export function unconfirmCashTx(data:Data,txId:string):Data{
  const row=data.tx.find(t=>t.id===txId);
  if(!row||row.card||row.kind==='card_payment')throw Error('Lançamento bancário não encontrado.');
  return {...data,tx:data.tx.map(t=>t.id===txId?{...t,paid:false,paidAt:undefined}:t)};
}
export function accountBalance(data:Data,account:string,at=today()){return (data.accounts.find(a=>a.id===account)?.opening||0)+data.tx.filter(t=>t.paid&&cashDate(t)<=at).reduce((s,t)=>s+(t.kind==='income'&&t.account===account?t.amount:0)-(t.kind==='expense'&&!t.card&&t.account===account?t.amount:0)-(t.kind==='transfer'&&t.account===account?t.amount:0)+(t.kind==='transfer'&&t.destination===account?t.amount:0)-(t.kind==='card_payment'&&t.account===account?t.amount:0),0)}
export const totalBalance=(d:Data,at=today())=>d.accounts.reduce((s,a)=>s+accountBalance(d,a.id,at),0);
export function summary(data:Data,m:string){const tx=data.tx.filter(t=>month(t.date)===m);const income=tx.filter(t=>t.kind==='income'&&t.paid).reduce((s,t)=>s+t.amount,0);const expense=tx.filter(t=>t.kind==='expense'&&t.paid).reduce((s,t)=>s+t.amount,0);const plannedExpense=tx.filter(t=>t.kind==='expense').reduce((s,t)=>s+t.amount,0);const plannedIncome=tx.filter(t=>t.kind==='income').reduce((s,t)=>s+t.amount,0);return {income,expense,plannedExpense,plannedIncome,savings:income-expense,rate:income?100*(income-expense)/income:0}}
// Meta de caixa: saldo de hoje utilizado uma única vez, receitas que ainda
// entrarão e despesas que ainda sairão no mês escolhido. Compras no cartão
// entram pelo saldo da fatura, não pelo status de confirmação da compra.
export type IncomeTargetSchedule='all'|'weekdays'|'custom';
export function dailyIncomeTarget(data:Data,m:string,schedule:IncomeTargetSchedule='all',customDays=20,now=today()){
  if(!validMonth(m))throw Error('Mês inválido.');
  const balance=totalBalance(data,now);
  const outstanding=data.tx.filter(t=>month(t.date)===m&&(!t.paid||cashDate(t)>now)&&!t.card);
  const incomes=outstanding.filter(t=>t.kind==='income').map(t=>({date:t.date,amount:t.amount}));
  const expenses=outstanding.filter(t=>t.kind==='expense').map(t=>({date:t.date,amount:t.amount}));
  for(const card of data.cards){
    const amount=invoice(data,card.id,m);
    if(amount>0)expenses.push({date:shiftMonth(m+'-01',0,card.due),amount});
  }
  const sum=(rows:{amount:number}[])=>rows.reduce((total,t)=>total+t.amount,0);
  const pendingIncome=sum(incomes),pendingExpense=sum(expenses);
  const shortfall=Math.max(0,pendingExpense-pendingIncome-balance);
  const end=new Date(m+'-01T00:00:00Z');end.setUTCMonth(end.getUTCMonth()+1,0);
  const remainingDates=Array.from({length:end.getUTCDate()},(_,i)=>m+'-'+String(i+1).padStart(2,'0')).filter(d=>d>=now);
  const remainingDays=remainingDates.length;
  const weekdayDates=remainingDates.filter(d=>{const weekday=new Date(d+'T00:00:00Z').getUTCDay();return weekday>=1&&weekday<=5});
  const weekdays=weekdayDates.length;
  const days=schedule==='weekdays'?weekdays:schedule==='custom'?Math.max(0,Math.min(remainingDays,Number.isFinite(customDays)?Math.floor(customDays):0)):remainingDays;
  const dailyGoal=days>0?Math.ceil(shortfall/days):null;
  // Além da média mensal, estime a maior necessidade acumulada até cada
  // vencimento. Dias personalizados sem datas não permitem essa estimativa.
  let dueGoal:number|null=null,urgentShortfall=0;
  if(remainingDays&&schedule!=='custom'){
    const workDates=schedule==='weekdays'?weekdayDates:remainingDates;
    for(const deadline of [...new Set(expenses.map(t=>t.date))].sort()){
      const needed=Math.max(0,sum(expenses.filter(t=>t.date<=deadline))-sum(incomes.filter(t=>t.date<=deadline))-balance);
      const availableDays=workDates.filter(d=>d<=(deadline<now?now:deadline)).length;
      if(availableDays)dueGoal=Math.max(dueGoal??0,Math.ceil(needed/availableDays));
      else urgentShortfall=Math.max(urgentShortfall,needed);
    }
    if(dueGoal!==null&&dailyGoal!==null)dueGoal=Math.max(dueGoal,dailyGoal);
  }
  return {balance,pendingIncome,pendingExpense,shortfall,days,remainingDays,weekdays,dailyGoal,dueGoal,urgentShortfall};
}
export const categorySpend=(d:Data,m:string,c:string)=>d.tx.filter(t=>t.kind==='expense'&&month(t.date)===m&&t.category===c).reduce((s,t)=>s+t.amount,0);
export function invoice(d:Data,card:string,m?:string){const tx=d.tx.filter(t=>t.card===card&&(!m||t.invoice===m));const charges=tx.filter(t=>t.kind==='expense').reduce((s,t)=>s+t.amount,0);const payments=tx.filter(t=>t.kind==='card_payment'&&t.paid).reduce((s,t)=>s+t.amount,0);return Math.max(0,charges-payments)}
export function registerCardPayment(data:Data,card:Card,invoiceMonth:string,account:string,amount:number,date:string):Data{
  const outstanding=invoice(data,card.id,invoiceMonth);
  if(!Number.isSafeInteger(amount)||amount<=0||amount>outstanding)throw Error('Valor inválido para a fatura em aberto.');
  if(!data.accounts.some(a=>a.id===account))throw Error('Selecione a conta de pagamento.');
  const tx=amount===outstanding?data.tx.map(t=>t.card===card.id&&t.invoice===invoiceMonth&&t.kind==='expense'?{...t,paid:true}:t):data.tx;
  return {...data,tx:[...tx,{id:id(),name:'Pagamento '+card.name,kind:'card_payment',amount,date,category:'Cartão',account,card:card.id,invoice:invoiceMonth,paid:true}]};
}
// Uma transferência real para uma compra no cartão reduz a fatura e o saldo
// bancário uma única vez. A confirmação isolada do lançamento não faz isso.
export const hasItemPayment=(data:Data,txId:string)=>data.tx.some(t=>t.kind==='card_payment'&&t.paid&&t.paymentFor===txId);
export function registerCardItemPayment(data:Data,txId:string,account:string,date:string,now=today()):Data{
  const item=data.tx.find(t=>t.id===txId&&t.kind==='expense'&&t.card);
  if(!item)throw Error('Compra no cartão não encontrada.');
  if(hasItemPayment(data,item.id))throw Error('O pagamento desta parcela já foi registrado.');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date+'T00:00:00Z'))||new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date||date>now)throw Error('Informe a data real do pagamento, sem data futura.');
  const card=data.cards.find(c=>c.id===item.card);if(!card)throw Error('Cartão não encontrado.');
  const m=item.invoice??month(item.date);
  if(invoice(data,card.id,m)<item.amount)throw Error('A fatura já foi paga ou seu saldo aberto é menor que esta parcela. Não registre um valor duplicado.');
  const paid=registerCardPayment(data,card,m,account,item.amount,date);
  return {...paid,tx:paid.tx.map(t=>t.id===item.id?{...t,paid:true}:t.id===paid.tx.at(-1)?.id?{...t,name:'Pagamento • '+item.name,paymentFor:item.id}:t)};
}
export function removeCardItemPayment(data:Data,paymentId:string):Data{
  const p=data.tx.find(t=>t.id===paymentId&&t.kind==='card_payment'&&t.paymentFor);
  if(!p)throw Error('Pagamento individual não encontrado.');
  const tx=data.tx.filter(t=>t.id!==p.id).map(t=>t.id===p.paymentFor?{...t,paid:false}:t);
  return {...data,tx};
}
export function projection(d:Data,start=planningMonth(d),now=today()){let balance=totalBalance(d,now);return Array.from({length:12},(_,i)=>{const m=month(shiftMonth(start+'-01',i));const due=d.tx.filter(t=>month(t.date)===m&&(!t.paid||cashDate(t)>now));const income=due.filter(t=>t.kind==='income').reduce((s,t)=>s+t.amount,0);const expense=due.filter(t=>t.kind==='expense'&&!t.card).reduce((s,t)=>s+t.amount,0);const cards=d.cards.reduce((s,c)=>s+invoice(d,c.id,m),0);balance+=income-expense-cards;return {month:m,income,expense:expense+cards,balance}})}
export function demo():Data{const d=blank(),m=month(),a=id(),b=id(),c=id();d.accounts=[{id:a,name:'Conta principal',type:'Corrente',opening:220000},{id:b,name:'Reserva',type:'Poupança',opening:150000}];d.cards=[{id:c,name:'Cartão principal',limit:350000,closing:15,due:23}];const sample:[string,Kind,number,string,number,boolean][]=[['Salário mensal','income',480000,'Salário',1,true],['Aluguel','expense',125000,'Moradia',5,true],['Supermercado','expense',43890,'Alimentação',8,true],['Internet','expense',10990,'Assinaturas',10,true],['Combustível','expense',18500,'Transporte',12,true],['Energia elétrica','expense',16900,'Moradia',25,false],['Freelance','income',60000,'Renda extra',28,false]];d.tx=sample.map(([name,kind,amount,category,day,paid])=>({id:id(),name,kind,amount,category,date:m+'-'+String(day).padStart(2,'0'),paid,account:a}));d.tx.push(...installments({id:id(),name:'Compra demonstrativa',kind:'expense',amount:36000,date:m+'-03',category:'Compras',account:'',card:c,paid:true},3,d.cards[0]));for(let i=1;i<6;i++){let date=shiftMonth(m+'-01',-i);d.tx.push({id:id(),name:'Receita histórica',kind:'income',amount:400000+i*7000,date,category:'Salário',account:a,paid:true},{id:id(),name:'Despesa histórica',kind:'expense',amount:310000-i*6000,date,category:'Outros',account:a,paid:true})}d.budgets=[{id:id(),month:m,category:'Alimentação',limit:70000},{id:id(),month:m,category:'Moradia',limit:150000},{id:id(),month:m,category:'Transporte',limit:40000}];d.goals=[{id:id(),name:'Reserva de emergência',target:1000000,saved:250000,deadline:shiftMonth(today(),12)},{id:id(),name:'Viagem',target:500000,saved:125000,deadline:shiftMonth(today(),8)}];d.debts=[{id:id(),name:'Financiamento exemplo',balance:320000,payment:42000,rate:1.2,due:shiftMonth(today(),1)}];d.investments=[{id:id(),name:'Renda fixa exemplo',type:'Renda fixa',contributed:200000,value:207000}];return d}
export function suggest(name:string){const n=name.toLowerCase();return /mercado|food|restaurante|padaria/.test(n)?'Alimentação':/uber|posto|combust|99 /.test(n)?'Transporte':/sal.rio|folha/.test(n)?'Salário':/energia|aluguel|água/.test(n)?'Moradia':'Outros'}
export function parseStatement(content:string,account:string):Tx[]{const make=(name:string,date:string,value:number):Tx=>({id:id(),name,kind:value<0?'expense':'income',amount:Math.abs(value),date,paid:true,category:suggest(name),account});let result:Tx[]=[];if(/<STMTTRN>/i.test(content)){for(const t of content.match(/<STMTTRN>[\s\S]*?(?:<\/STMTTRN>|(?=<STMTTRN>)|$)/gi)||[]){const get=(k:string)=>t.match(new RegExp('<'+k+'>([^<\r\n]+)','i'))?.[1]?.trim()||'';const date=get('DTPOSTED').slice(0,8).replace(/^(\d{4})(\d{2})(\d{2})$/,'$1-$2-$3');const v=cents(get('TRNAMT'));result.push({...make(get('MEMO')||get('NAME')||'Movimentação',date,v),source:get('FITID')||undefined})}}else{const lines=content.replace(/^\uFEFF/,'').trim().split(/\r?\n/);const sep=lines[0]?.includes(';')?';':',';const split=(l:string)=>{let a:string[]=[],k='',q=false;for(let i=0;i<l.length;i++){const ch=l[i];if(ch==='"'){if(q&&l[i+1]==='"'){k+='"';i++}else q=!q}else if(ch===sep&&!q){a.push(k.trim());k=''}else k+=ch}a.push(k.trim());return a};const h=split(lines.shift()||'').map(x=>x.toLowerCase());const idx=(...names:string[])=>h.findIndex(x=>names.includes(x));const di=idx('data','date'),ni=idx('descrição','descricao','description','histórico','historico'),vi=idx('valor','amount','value');if([di,ni,vi].includes(-1))throw Error('CSV precisa de colunas data, descrição e valor.');for(const l of lines.filter(Boolean)){const a=split(l);let date=a[di]||'';if(date.includes('/'))date=date.split('/').reverse().join('-');let v=a[vi]||'';if(v.includes(','))v=v.replace(/\./g,'').replace(',','.');result.push(make(a[ni]||'Movimentação',date,cents(v)))}}if(!result.length||result.some(t=>!/^\d{4}-\d{2}-\d{2}$/.test(t.date)||!Number.isFinite(Date.parse(t.date+'T00:00:00Z'))||new Date(t.date+'T00:00:00Z').toISOString().slice(0,10)!==t.date||!Number.isSafeInteger(t.amount)||t.amount<=0))throw Error('Extrato vazio ou contém data/valor inválido.');return result}
export const duplicate=(t:Tx,existing:Tx[])=>existing.some(x=>x.account===t.account&&(x.card||'')===(t.card||'')&&(x.destination||'')===(t.destination||'')&&((t.source&&t.source===x.source)||(x.date===t.date&&x.kind===t.kind&&x.amount===t.amount&&x.name.toLowerCase()===t.name.toLowerCase())));
