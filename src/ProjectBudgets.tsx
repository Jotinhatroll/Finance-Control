import {useState} from 'react';
import {Plus,Pencil,Trash2,CalendarDays,Users,Check,FileText,ChartPie} from 'lucide-react';
import type {Data} from './finance';
import {dateLabel,id,today} from './finance';
import {parseProjectMoney,projectTotals,saveProject,validateProject} from './projectBudgets';
import type {ProjectBudget} from './projectBudgets';
type Draft={id:string;name:string;date:string;limit:string;guests:string;notes:string;items:{id:string;name:string;amount:string}[]};
const draftOf=(p?:ProjectBudget):Draft=>({id:p?.id||id(),name:p?.name||'',date:p?.date||today(),limit:p?String(p.limit/100):'',guests:p?.guests?String(p.guests):'',notes:p?.notes||'',items:p?.items.map(x=>({...x,amount:String(x.amount/100)}))||[]});
export function ProjectBudgets({data,commit,show}:{data:Data;commit:(next:Data,notice?:string)=>Promise<void>;show:(amount:number)=>string}){
 const [draft,setDraft]=useState<Draft|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const projects=data.projectBudgets||[];
 const open=(p?:ProjectBudget)=>{if(!busy){setDraft(draftOf(p));setError('')}};
 async function save(e:React.FormEvent){
  e.preventDefault();if(!draft||busy)return;setBusy(true);setError('');
  try{
   const p:ProjectBudget={id:draft.id,name:draft.name.trim(),date:draft.date,limit:parseProjectMoney(draft.limit),guests:draft.guests?Number(draft.guests):undefined,notes:draft.notes.trim(),items:draft.items.map(x=>({id:x.id,name:x.name.trim(),amount:parseProjectMoney(x.amount)}))};
   validateProject(p);await commit(saveProject(data,p),'Orçamento do projeto salvo.');setDraft(null);
  }catch(e){setError(e instanceof Error?e.message:'Não foi possível salvar.')}finally{setBusy(false)}
 }
 async function remove(p:ProjectBudget){
  if(busy||!confirm('Excluir somente este orçamento de projeto? Suas movimentações não serão afetadas.'))return;
  setBusy(true);setError('');
  try{await commit({...data,projectBudgets:projects.filter(x=>x.id!==p.id)},'Orçamento excluído.')}catch(e){setError(e instanceof Error?e.message:'Não foi possível excluir.')}finally{setBusy(false)}
 }
 return <section className="panel project-budgets"><div className="panel-head"><div><h2>Orçamentos de projetos</h2><p>Compare cenários de eventos, viagens ou compras, sem alterar o saldo e o fluxo mensal.</p></div><button className="primary" disabled={busy} onClick={()=>open()}><Plus size={16}/> Novo projeto</button></div>
 {!projects.length&&<div className="empty"><ChartPie size={26}/><p>Nenhum orçamento de projeto. Crie um teto e detalhe as despesas.</p></div>}
 <div className="project-grid">{projects.map(p=>{
 const t=projectTotals(p);return <article key={p.id} className="project-card"><div className="between"><div><h2>{p.name}</h2><div className="project-meta"><CalendarDays size={13}/>{dateLabel(p.date)}{p.guests&&<><Users size={13}/>{p.guests} pessoas</>}</div></div><div className="actions"><button type="button" className="icon-btn" disabled={busy} aria-label={'Editar '+p.name} onClick={()=>open(p)}><Pencil size={16}/></button><button type="button" className="icon-btn danger" disabled={busy} aria-label={'Excluir '+p.name} onClick={()=>void remove(p)}><Trash2 size={16}/></button></div></div>
 <div className="project-stats"><div><small>Teto do projeto</small><b>{show(p.limit)}</b></div><div><small>Despesas estimadas</small><b>{show(t.planned)}</b></div><div><small>{t.remaining>=0?'Reserva disponível':'Acima do teto'}</small><b className={t.remaining<0?'red-text':'green-text'}>{show(Math.abs(t.remaining))}</b></div></div>
 <div className="progress" role="progressbar" aria-label="Percentual do teto planejado" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100,Math.round(t.percent))}><div style={{width:Math.min(100,Math.max(0,t.percent))+'%',background:t.remaining<0?'var(--red)':undefined}}/></div>
 <div className="project-foot"><small>{p.items.length} itens · {t.percent.toFixed(1).replace('.',',')}% do teto planejado</small>{p.guests&&<small>{show(Math.ceil(t.planned/p.guests))} por pessoa</small>}</div>
 <details><summary><FileText size={15}/> Ver despesas detalhadas</summary><div className="table-scroll"><table><thead><tr><th>Despesa</th><th>Valor planejado</th></tr></thead><tbody>{p.items.map(x=><tr key={x.id}><td>{x.name}</td><td>{show(x.amount)}</td></tr>)}<tr><td><b>Subtotal</b></td><td><b>{show(t.planned)}</b></td></tr><tr><td>{t.remaining>=0?'Reserva':'Excesso'}</td><td>{show(Math.abs(t.remaining))}</td></tr><tr><td><b>Teto</b></td><td><b>{show(p.limit)}</b></td></tr></tbody></table></div>{p.notes&&<p className="project-notes">{p.notes}</p>}</details></article>
 })}</div>
 {error&&!draft&&<p className="error" role="alert">{error}</p>}
 {draft&&<div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget&&!busy)setDraft(null)}}><form className="modal project-modal" onSubmit={save}><div className="panel-head"><h2>{projects.some(x=>x.id===draft.id)?'Editar projeto':'Novo orçamento de projeto'}</h2></div><div className="form-grid"><label>Nome do projeto<input required maxLength={120} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></label><label>Data prevista<input required type="date" value={draft.date} onChange={e=>setDraft({...draft,date:e.target.value})}/></label><label>Teto em reais<input required type="number" min="0.01" step="0.01" value={draft.limit} onChange={e=>setDraft({...draft,limit:e.target.value})}/></label><label>Pessoas (opcional)<input type="number" min="1" step="1" value={draft.guests} onChange={e=>setDraft({...draft,guests:e.target.value})}/></label></div>
 <label className="project-notes-label">Observações<textarea rows={3} maxLength={2000} value={draft.notes} onChange={e=>setDraft({...draft,notes:e.target.value})}/></label>
 <h2>Despesas previstas</h2><div className="project-edit-list">{draft.items.map((x,i)=><div key={x.id} className="project-edit-row"><label>Item {i+1}<input required maxLength={200} value={x.name} onChange={e=>setDraft({...draft,items:draft.items.map(y=>y.id===x.id?{...y,name:e.target.value}:y)})}/></label><label>Valor (R$)<input required type="number" min="0" step="0.01" value={x.amount} onChange={e=>setDraft({...draft,items:draft.items.map(y=>y.id===x.id?{...y,amount:e.target.value}:y)})}/></label><button type="button" className="icon-btn danger" aria-label={'Remover item '+(i+1)} onClick={()=>setDraft({...draft,items:draft.items.filter(y=>y.id!==x.id)})}><Trash2 size={16}/></button></div>)}</div>
 <button type="button" className="secondary" onClick={()=>setDraft({...draft,items:[...draft.items,{id:id(),name:'',amount:''}]})} disabled={draft.items.length>=200}><Plus size={15}/> Adicionar despesa</button>
 {error&&<p role="alert" className="error">{error}</p>}<div className="modal-actions"><button type="button" className="secondary" disabled={busy} onClick={()=>setDraft(null)}>Cancelar</button><button className="primary" disabled={busy}><Check size={16}/>{busy?'Salvando…':'Salvar orçamento'}</button></div></form></div>}
 </section>
}
