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
      <div><h2 id="daily-income-heading">Meta diária de renda</h2><p>Quanto falta ganhar para cobrir as despesas do mês selecionado.</p></div>
      <span className="metric-icon green"><Target size={21}/></span>
    </div>
    <div className="daily-goal-summary">
      <div><small>Receitas previstas</small><b>{show(goal.plannedIncome)}</b></div>
      <div><small>Despesas previstas</small><b>{show(goal.plannedExpense)}</b></div>
      <div><small>Renda extra necessária</small><b className={goal.shortfall>0?'red-text':'green-text'}>{show(goal.shortfall)}</b></div>
    </div>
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
        <small>{closed?'Escolha o mês atual ou um mês futuro para planejar a meta.':goal.dailyGoal===null?'Escolha dias de trabalho para calcular a meta.':goal.plannedExpense===0?'Nenhuma despesa prevista cadastrada neste mês.':goal.shortfall===0?'As receitas previstas já cobrem as despesas deste mês.':'Renda adicional por dia, após custos da atividade.'}</small>
      </div>
    </div>
    <p className="daily-goal-note">Considera receitas e despesas previstas, inclusive lançamentos confirmados, sem usar seu saldo disponível nem contar faturas duas vezes. A média mensal não garante dinheiro a tempo de cada vencimento. Desconte gasolina e outros custos da atividade que ainda não estejam nas despesas cadastradas.</p>
  </section>;
}
