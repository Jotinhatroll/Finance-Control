import {createClient} from '@supabase/supabase-js';import {blank,Data,demo,materialize} from './finance';
const url=import.meta.env.VITE_SUPABASE_URL;const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const supabase=url&&key?createClient(url,key):null;
const localKey='finance-control-demo-v1';
export function readDemo():Data{try{const raw=localStorage.getItem(localKey);if(raw){const prior=JSON.parse(raw) as Data;const next=materialize(prior);if(next!==prior)saveDemo(next);return next}}catch{}return demo()}
export function saveDemo(d:Data){localStorage.setItem(localKey,JSON.stringify(d))}
export async function readCloud(userId:string){if(!supabase)throw Error('Supabase não configurado');const {data,error}=await supabase.from('finance_workspaces').select('data,revision').eq('user_id',userId).maybeSingle();if(error)throw error;if(!data){const initial=blank();const {error:e}=await supabase.from('finance_workspaces').insert({user_id:userId,data:initial,revision:0});if(e)throw e;return {data:initial,revision:0}}return {data:data.data as Data,revision:Number(data.revision)}}
export async function saveCloud(userId:string,d:Data,revision:number){if(!supabase)throw Error('Supabase não configurado');const {data,error}=await supabase.from('finance_workspaces').update({data:d,revision:revision+1,updated_at:new Date().toISOString()}).eq('user_id',userId).eq('revision',revision).select('revision').maybeSingle();if(error)throw error;if(!data)throw Error('Dados alterados em outra sessão. Recarregue a página antes de tentar novamente.');return Number(data.revision)}
