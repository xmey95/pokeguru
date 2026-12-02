import {it,expect} from 'vitest'
import {join} from 'node:path'
import {deliveryApplicationFixture} from './fixtures/guide-delivery-application'
import {AiAnalysisWork,readAiWorkflow} from '../src/main/ai-analysis-work'
import {appGuideWorkflowInput,authorizeAppGuideWorkflow} from '../src/main/guide-app-workflow'
import {authorizeGuideUntilValid} from '../src/main/guide-run-policy'
import {guideTransportVersion,hasMinimumGuideTransport,pinMinimumGuideTransport} from '../src/main/guide-transport-selection'
import {createGuideRequestPlanner,unpackGuideData} from '../src/main/guide-request-budget'
import {auditTransportData,guideTransportData} from '../src/main/guide-audit-transport'
import {guideSource} from '../src/main/matchup-guide-packet'

const config={provider:'codex' as const,source:'global' as const,model:null,reasoningEffort:null}
it('pins compact selection on new app actions and retains it across paid recovery',()=>{
 const f=deliveryApplicationFixture(),dir=join(f.folder,'transport');let work=new AiAnalysisWork(dir,f.jobs,f.job.id,new AbortController().signal,appGuideWorkflowInput('matchup-generate',[],true))
 try{
  authorizeAppGuideWorkflow(work,f.job,f.options.packet,config);expect(hasMinimumGuideTransport(work.archive)).toBe(true)
  work.archive.saveValue('guide-attempt-start','001',{sequence:1});const workflow=readAiWorkflow(dir,f.jobs,f.job.id)
  work.close();work=new AiAnalysisWork(dir,f.jobs,f.job.id,new AbortController().signal);authorizeAppGuideWorkflow(work,f.job,f.options.packet,config)
  expect(guideTransportVersion(work.archive)).toBe(5);expect(readAiWorkflow(dir,f.jobs,f.job.id)).toEqual(workflow)
  expect(()=>pinMinimumGuideTransport(work.archive,f.options.packet,{...config,model:'different'})).toThrow('modello')
 }finally{work.close();f.close()}
})
it.each([1,2,3,4] as const)('retains the original format when reopening a paid v%i workflow',version=>{
 const f=deliveryApplicationFixture(),dir=join(f.folder,'legacy-transport')
 let work=new AiAnalysisWork(dir,f.jobs,f.job.id,new AbortController().signal,{...appGuideWorkflowInput('matchup-generate',[],true),guideTransport:`minimum-visible-v${version}`})
 try{
  authorizeAppGuideWorkflow(work,f.job,f.options.packet,config)
  work.archive.saveValue('guide-attempt-start','001',{sequence:1})
  work.close()
  work=new AiAnalysisWork(dir,f.jobs,f.job.id,new AbortController().signal,appGuideWorkflowInput('matchup-generate',[],true))
  authorizeAppGuideWorkflow(work,f.job,f.options.packet,config)
  expect(guideTransportVersion(work.archive)).toBe(version)
  expect(()=>pinMinimumGuideTransport(work.archive,f.options.packet,config,5)).toThrow('Versione')
 }finally{work.close();f.close()}
})
it('matches quantitative response contracts by ID and retains every fact, task and repair in the projected batch',()=>{
 const stage='review-premise-audit-language'
 const contracts=[{type:'integer',maximum:60},{type:'string',const:'revise'}]
 const units=contracts.map((reviewSchema,i)=>({unitId:String(i),task:'Cover all spans '+i,data:{reviewSchema,packet:{sources:['rule','card']},targets:[i],context:{inventory:i},previousInvalid:{raw:i}}}))
 const schema={properties:{units:{items:{anyOf:units.map(u=>({properties:{unitId:{const:u.unitId},response:u.data.reviewSchema}})).reverse()}}}}
 const context={packet:{sources:['all sources']},previousTimeouts:[1],selectedOpponentListId:'opponent'}
 const data={...context,ourCapabilities:[1],opponentCapabilities:[2],developmentCandidates:[3],units}
 const original=JSON.stringify([data,schema])
 expect(auditTransportData(stage,data,schema)).toEqual({...context,units:units.map(u=>({...u,data:{packet:u.data.packet,targets:u.data.targets,context:u.data.context,previousInvalid:u.data.previousInvalid}}))})
 expect(auditTransportData('review-premise-main',data,schema)).toBe(data)
 for(const mismatched of [
  {...data,units:[units[0],units[0]]},
  {...data,units:[units[0],{...units[1],unitId:'unknown'}]},
  {...data,units:[units[0],{...units[1],data:{...units[1].data,reviewSchema:contracts[0]}}]}
 ])expect(auditTransportData(stage,mismatched,schema)).toBe(mismatched)
 expect(JSON.stringify([data,schema])).toBe(original)
})
it('retains exact cards, rules, both lists, retry evidence and independently scoped packets during physical repair',()=>{
 const stage='segments-finite-position-repair',body='archived observation '.repeat(40)
 const aggregate=guideSource('events','aggregate','Original events','https://example.test/event',body)
 const other=guideSource('events','aggregate','Different snapshot',null,body+' child')
 const card=guideSource('card:p','card','Card',null,body),rules=guideSource('rules','rules','Rules',null,body)
 const small=guideSource('small','aggregate','Short',null,'small')
 const invalid={...aggregate,id:'inconsistent',hash:'mismatch'}
 const packet={ourList:{cards:[1]},opponentLists:[{cards:[2]}],sources:[aggregate,card,rules,small,invalid]}
 const child={...packet,sources:[other,rules,card]}
 const unit={stage:'segment-position-repair-case-2',data:{packet:child,previousInvalid:{raw:body},candidates:[1]}}
 const data={packet,units:[unit]},original=JSON.stringify(data)
 const sent=guideTransportData(3,stage,data,{})
 const marker=(s:typeof aggregate)=>{const {content,...rest}=s;return {...rest,contentOmitted:true}}
 expect(sent).toEqual({packet:{...packet,sources:[marker(aggregate),card,rules,small,invalid]},units:[{...unit,data:{...unit.data,packet:{...child,sources:[marker(other),rules,card]}}}]})
 expect(JSON.stringify(data)).toBe(original)
 for(const version of [1,2] as const)expect(guideTransportData(version,stage,data,{})).toBe(data)
 for(const otherStage of ['review-finite-guide','prose-finite-units','review-premise-main','review-premise-audit-language'])expect(guideTransportData(3,otherStage,data,{})).toBe(data)
 const mixed={packet,units:[unit,{...unit,stage:'other-task'}]}
 expect(guideTransportData(3,stage,mixed,{})).toBe(mixed)
})
it('locates the failed quoted quantity in the rejected v4 response, preserving that response and its verdict',()=>{
 const stage='review-premise-audit-language',reviewSchema={type:'object'}
 const schema={properties:{units:{items:{anyOf:[{properties:{unitId:{const:'id'},response:reviewSchema}}]}}}}
 const raw={reviewedHash:'hash',verdict:'revise',targets:{t0:{annotations:[{kind:'source',spanId:'s0',declaredCount:3,source:{id:'card:1',quote:'Draw 2 cards.'}}]}}}
 const facts={reviewProtocol:4,reviewedHash:'hash',targets:[{key:'t0',spans:[{id:'s0'}]}],previousInvalid:{raw,message:'Audit semantico: valore assente dalla citazione.'}}
 const project=(fields:typeof facts)=>(auditTransportData(stage,{units:[{unitId:'id',data:{...fields,reviewSchema}}]},schema) as any).units[0].data
 expect(project(facts)).toEqual({...facts,rejectedSourceQuantity:{targetKey:'t0',spanId:'s0',sourceId:'card:1',declaredCount:3,quantitiesInQuote:[2]}})
 expect(project({...facts,reviewedHash:'other'}).rejectedSourceQuantity).toBeUndefined()
 expect(project({...facts,previousInvalid:{raw,message:'Different rejection'}}).rejectedSourceQuantity).toBeUndefined()
})
it('prunes a fitting dense request only when its measured size improves, keeping its expanded bytes and reserve',()=>{
 const rows=Array.from({length:80},(_,i)=>({uniqueBusinessIdentity:'case-'+i,completeDescription:'Turn '+i,printedResourceCount:i,window:'before event',verified:true}))
 const packet={sources:rows.map(row=>({id:row.uniqueBusinessIdentity,content:JSON.stringify({...row,sourceDetails:row,originalSourceCondition:'Every eligible original card with complete timing and printed resource abilities.'})})),rows}
 const data={packet,units:Array(3).fill({data:{packet}})}
 const request=(v2:boolean,value:unknown=data)=>createGuideRequestPlanner(true,v2)('plan','Read the original rows.',value,{},[],100,3,1,true,true,true,true)
 const legacy=request(false),current=request(true)
 expect(legacy.budget.fitsTarget).toBe(true)
 expect(current.budget.visibleTokens).toBeLessThan(legacy.budget.visibleTokens)
 expect(JSON.stringify(unpackGuideData(current.data))).toBe(JSON.stringify(data))
 expect(current.budget.reservedOutput).toBe(legacy.budget.reservedOutput)
 expect(request(true,{rows}).prompt).toBe(request(false,{rows}).prompt)
})
it('does not upgrade old until-valid workflows, historical paid jobs or malformed markers',()=>{
 const f=deliveryApplicationFixture(),work=new AiAnalysisWork(join(f.folder,'legacy'),f.jobs,f.job.id,new AbortController().signal,{kind:'matchup-generate',args:[],guideVersion:1,guideConvergence:'until-valid'})
 try{
  authorizeAppGuideWorkflow(work,f.job,f.options.packet,config);expect(hasMinimumGuideTransport(work.archive)).toBe(false)
  work.archive.saveValue('guide-attempt-start','001',{sequence:1});expect(()=>pinMinimumGuideTransport(work.archive,f.options.packet,config)).toThrow('job storico')
  expect(hasMinimumGuideTransport(work.archive)).toBe(false)
 }finally{work.close();f.close()}
 const bad=deliveryApplicationFixture(),invalid=new AiAnalysisWork(join(bad.folder,'bad'),bad.jobs,bad.job.id,new AbortController().signal,{kind:'matchup-generate',args:[],guideVersion:1,guideTransport:'forged' as any})
 try{expect(()=>readAiWorkflow(invalid.directory,bad.jobs,bad.job.id)).toThrow('ripresa');expect(hasMinimumGuideTransport(invalid.archive)).toBe(false)}finally{invalid.close();bad.close()}
})
it('rejects foreign or malformed transport policies before planning',()=>{
 const f=deliveryApplicationFixture()
 try{
  expect(()=>pinMinimumGuideTransport(f.archive,f.options.packet,config)).toThrow('autorità')
  authorizeGuideUntilValid(f.archive,f.options.packet,config,'user:independent-transport-test',new Date().toISOString())
  f.archive.saveValue('guide-transport-selection-v1','policy',{version:1,selection:'minimum-visible',jobId:'foreign'})
  expect(()=>hasMinimumGuideTransport(f.archive)).toThrow('estranea')
 }finally{f.close()}
})
it('chooses an exact smaller transport below target while retaining all schema, facts and dynamic budget checks',()=>{
 const data={sources:Array.from({length:40},(_,i)=>({id:'independent-'+i,content:'Complete printed costs, amounts, effects, conditions and timing. '.repeat(12)}))},schema={type:'object',properties:{answer:{type:'string',maxLength:600}},required:['answer'],additionalProperties:false},plan=createGuideRequestPlanner(true)
 const before=plan('plan','Exact independent facts',data,schema,[],100,4,1,false,true,true,true),after=plan('plan','Exact independent facts',data,schema,[],100,4,1,true,true,true,true)
 expect(before.budget.encoding).toBe('plain');expect(before.budget.fitsTarget).toBe(true);expect(after.budget.visibleTokens).toBeLessThan(before.budget.visibleTokens)
 expect(unpackGuideData(after.data)).toEqual(data);expect(after.budget.reservedOutput).toBe(before.budget.reservedOutput);expect(after.budget.margin).toBe(before.budget.margin)
 const blocked=plan('plan','Exact independent facts',data,schema,[],4,4,1,true,true,true,true)
 expect(blocked.budget.fits).toBe(false);expect(unpackGuideData(blocked.data)).toEqual(data)
})
