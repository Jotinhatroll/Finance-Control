import type {Data} from './finance';
export type BudgetLine={id:string;name:string;amount:number};
export type ProjectBudget={id:string;name:string;date:string;limit:number;guests?:number;notes?:string;items:BudgetLine[]};
const validAmount=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0&&v<=100000000000;
const normalized=(s:string)=>s.trim().normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/\s+/g,' ');
export function projectTotals(p:ProjectBudget){
 const planned=p.items.reduce((a,x)=>a+x.amount,0);
 return {planned,remaining:p.limit-planned,percent:p.limit>0?planned/p.limit*100:0};
}
export function validateProject(p:ProjectBudget){
 if(!p.id||!p.name.trim()||p.name.length>120)throw Error('Informe um nome de até 120 caracteres.');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(p.date)||Number.isNaN(Date.parse(p.date+'T12:00:00Z'))||new Date(p.date+'T12:00:00Z').toISOString().slice(0,10)!==p.date)throw Error('Informe uma data válida.');
 if(!validAmount(p.limit)||p.limit===0)throw Error('Informe um teto positivo.');
 if(p.guests!=null&&(!Number.isSafeInteger(p.guests)||p.guests<1||p.guests>100000))throw Error('Informe uma quantidade válida de pessoas.');
 if((p.notes?.length||0)>2000)throw Error('Observação muito longa.');
 if(p.items.length>200)throw Error('Use até 200 itens por orçamento.');
 const ids=new Set<string>(), names=new Set<string>();
 for(const line of p.items){
  const key=normalized(line.name);
  if(!line.id||!key||line.name.length>200||!validAmount(line.amount))throw Error('Confira a descrição e o valor de cada item.');
  if(ids.has(line.id)||names.has(key))throw Error('Há itens repetidos neste orçamento.');
  ids.add(line.id);names.add(key);
 }
 if(!Number.isSafeInteger(projectTotals(p).planned))throw Error('Total inválido.');
 return p;
}
export function saveProject(data:Data,p:ProjectBudget):Data{
 validateProject(p);
 const prior=data.projectBudgets||[];
 if(prior.some(x=>x.id!==p.id&&normalized(x.name)===normalized(p.name)))throw Error('Já existe um orçamento com este nome.');
 return {...data,projectBudgets:[...prior.filter(x=>x.id!==p.id),p]};
}
export function parseProjectMoney(value:string){
 const v=value.trim().replace(',','.');
 if(!/^\d+(?:\.\d{1,2})?$/.test(v))throw Error('Informe valores em reais, com até duas casas decimais.');
 const cents=Math.round(Number(v)*100);
 if(!validAmount(cents))throw Error('Valor inválido.');
 return cents;
}
