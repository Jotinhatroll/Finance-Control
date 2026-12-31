import {useState} from 'react';
import {Target} from 'lucide-react';
import {dailyIncomeTarget,type Data,type IncomeTargetSchedule} from './finance';

export function DailyIncomeTarget({data,m,current,show}:{data:Data;m:string;current:string;show:(value:number)=>string}){
  const [schedule,setSchedule]=useState<IncomeTargetSchedule>('all');
  const [customDays,setCustomDays]=useState(20);
  const goal=dailyIncomeTarget(data,m,schedule,customDays,current);
  const closed=goal.remainingDays===0;
  const currentMonth=m===current.slice(0,7);

  return <section className="panel daily-goal" aria-labelledby="daily-income-heading">
    <div className="panel-head">
      <div><h2 id="daily-income-heading">Meta diária de renda</h2><p>Quanto falta ganhar para quitar as contas em aberto do mês selecionado.</p></div>
      <span className="metric-icon green"><Target size={21}/></span>
    </div>
    {!closed&&<div className="daily-goal-summary">
      <div><small>Saldo disponível hoje</small><b>{show(goal.balance)}</b></div>
      <div><small>Receitas a receber</small><b>{show(goal.pendingIncome)}</b></div>
      <div><small>Despesas em aberto</small><b>{show(goal.pendingExpense)}</b></div>
      <div><small>Renda extra necessária</small><b className={goal.shortfall>0?'red-text':'green-text'}>{show(goal.shortfall)}</b></div>
    </div>}
    {!closed&&<div className="daily-goal-controls">
      <label>Dias de trabalho
        <select value={schedule} onChange={e=>setSchedule(e.target.value as IncomeTargetSchedule)}>
          <option value="all">Todos os dias</option>
          <option value="weekdays">Segunda a sexta</option>
          <option value="custom">Quantidade personalizada</option>
        </select>
      </label>
      {schedule==='custom'&&<label>Quantos dias você vai trabalhar?
        <select value={goal.days} onChange={e=>setCustomDays(Number(e.target.value))}>
          {Array.from({length:goal.remainingDays+1},(_,i)=><option key={i} value={i}>{i} {i===1?'dia':'dias'}</option>)}
        </select>
      </label>}
      <small>{currentMonth?`Restam ${goal.remainingDays} dias no mês (incluindo hoje).`:`O mês tem ${goal.remainingDays} dias.`}</small>
    </div>}
    <div className="daily-goal-result" aria-live="polite">
      <div>
        <small>Meta líquida por dia</small>
        <strong>{goal.dailyGoal===null?'—':show(goal.dailyGoal)}</strong>
      </div>
      <div>
        {closed?<b>Mês encerrado</b>:<b>{goal.days} {goal.days===1?'dia':'dias'} de trabalho</b>}
        <small>{closed?'Escolha o mês atual ou um mês futuro para planejar a meta.':goal.dailyGoal===null?'Escolha dias de trabalho para calcular a meta.':goal.shortfall===0?'O saldo e as receitas a receber cobrem as contas em aberto.':'Renda adicional por dia, após custos da atividade.'}</small>
      </div>
    </div>
    {!closed&&goal.dueGoal!==null&&goal.dueGoal>(goal.dailyGoal??0)&&<div className="daily-goal-summary" style={{marginTop:12,gridTemplateColumns:'1fr'}}><div><small>Meta por dia para os vencimentos</small><b>{show(goal.dueGoal)}</b></div></div>}
    {!closed&&goal.urgentShortfall>0&&<p className="daily-goal-note red-text">Há {show(goal.urgentShortfall)} a cobrir antes do primeiro dia de trabalho disponível.</p>}
    {!closed&&<p className="daily-goal-note">Usa o saldo de hoje, as receitas ainda a receber e as contas em aberto do mês, sem repetir pagamentos ou faturas. Não reserva valores para outros meses. A meta por vencimento supõe que as receitas entrem nas datas previstas; desconte gasolina e outros custos ainda não cadastrados.</p>}
  </section>;
}
