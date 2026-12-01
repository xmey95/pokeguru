/** Offline paired replay. Pick the median historical size in every batch stage
 * before examining the savings. Rebuild the structured-output schema from the
 * paid child descriptors and reconcile its token count with the original plan.
 */
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {writeFileSync} from 'node:fs'
import {AiEvidenceArchive} from '../src/main/ai-evidence-archive'
import {guideTransportData} from '../src/main/guide-audit-transport'
import {guideTransportVersion} from '../src/main/guide-transport-selection'
import {createGuideRequestPlanner, localGuideTokens, unpackGuideData, GUIDE_WIRE_INSTRUCTIONS} from '../src/main/guide-request-budget'
import {GUIDE_WIRE_V2_INSTRUCTIONS} from '../src/main/guide-wire-data'
import {GUIDE_WIRE_V3_INSTRUCTIONS, GUIDE_WIRE_V4_INSTRUCTIONS} from '../src/main/guide-wire-dense'
import {prepareGuideSegmentBatch} from '../src/main/guide-segment-batch'
import {compactGuideSchema, shortGuideSchemaRefs} from '../src/main/guide-schema-encoding'
import {guideHash} from '../src/main/matchup-guide-packet'

const [file, jobId, output, ...options] = process.argv.slice(2)
const compareV3 = options.includes('--v2-v3')
const timePlanning = options.includes('--time-planning')
const exactStage = options.find(s=>!s.startsWith('--'))
if (!file || !jobId || !output || options.some(s=>s!==exactStage && s!=='--v2-v3' && s!=='--time-planning')) throw Error('Usage: guide-token-replay database jobId new-output.json [stage-to-replay-in-full] [--v2-v3] [--time-planning]')
const db = new DatabaseSync(file, {readOnly: true})
const job = db.prepare('SELECT project_id,resource_id FROM ai_jobs WHERE id=?').get(jobId)
db.close()
assert(job)
const archive = new AiEvidenceArchive(file, {id: jobId, projectId: String(job.project_id), resourceId: String(job.resource_id)}, true)
const suffixes = [GUIDE_WIRE_INSTRUCTIONS, GUIDE_WIRE_V2_INSTRUCTIONS, GUIDE_WIRE_V3_INSTRUCTIONS, GUIDE_WIRE_V4_INSTRUCTIONS]
try {
  const archivedVersion = guideTransportVersion(archive)
  const stages = new Map<string, {key:string, visible:number, hash:string}[]>()
  for (const {key, value} of archive.values<any>('guide-attempt-start')) {
    const plan = archive.value<any>('guide-token-plan', key)
    if (!plan) continue
    const stage = stages.get(value.stage) ?? []
    stage.push({key, visible: plan.visibleTokens, hash: value.inputHash})
    stages.set(value.stage, stage)
  }
  if(exactStage && !stages.has(exactStage)) throw Error('Stage absent from this archive')
  const selections = [...stages].flatMap(([stage, attempts]) => {
    attempts.sort((a,b) => a.visible-b.visible || a.key.localeCompare(b.key))
    const chosen = exactStage ? (exactStage===stage?attempts:[]) : [attempts[Math.floor(attempts.length/2)]]
    return chosen.map(attempt => ({stage, attempts:attempts.length, ...attempt}))
  })
  const rows = [], excluded = []
  for (const {stage, attempts, key, hash, visible} of selections) {
    const data = archive.value<any>('guide-call-data', hash)?.data
    if (!Array.isArray(data?.units) || !data.units.length) { excluded.push({stage,key,reason:'no batch'}); continue }
    const requests = data.units.map((unit:any) => archive.value<any>('guide-finite-request-v1', unit.unitId)?.request)
    if (requests.some((r:any) => !r)) { excluded.push({stage,key,reason:'missing descriptor'}); continue }
    const batch = prepareGuideSegmentBatch(requests.map((r:any) => ({...r, cacheValidation:{id:r.validationId}, reserveCalls:0})), {stage,reserveCalls:0}).request
    assert.deepEqual((batch.data as any).units.map((u:any)=>u.unitId),data.units.map((u:any)=>u.unitId))
    const rawSchema = batch.schema
    const schema = shortGuideSchemaRefs(compactGuideSchema(rawSchema))
    const original = archive.value<any>('guide-prompt', hash).prompt
    assert.equal(guideHash(original), hash)
    const marker = '\n\nDATI CONGELATI:\n', offset = original.indexOf(marker)
    assert(offset >= 0)
    let instructions = original.slice(0,offset)
    for (const suffix of suffixes) if (instructions.endsWith('\n'+suffix)) { instructions=instructions.slice(0,-suffix.length-1); break }
    const archived = guideTransportData(archivedVersion,stage,data,rawSchema)
    assert.equal(JSON.stringify(unpackGuideData(JSON.parse(original.slice(offset+marker.length)))), JSON.stringify(archived))
    const schemaTokens = localGuideTokens(JSON.stringify(schema))
    assert.equal(localGuideTokens(original) + schemaTokens, visible)
    const budget = archive.value<any>('guide-token-plan',key)
    // Both arms use identical cold calibration, original units, schema and reserve.
    const baseline = guideTransportData(compareV3?2:1,stage,data,rawSchema)
    const projected = guideTransportData(compareV3?3:2,stage,data,rawSchema)
    const run = (input:unknown,version:1|2|3) => createGuideRequestPlanner(true,version)(stage,instructions,input,schema,[],budget.remainingCalls,budget.reservedCalls,budget.units,true,true,true,true)
    const baseVersion = compareV3?2:1, nextVersion = compareV3?3:2
    const before = run(baseline,baseVersion)
    const after = run(projected,nextVersion)
    let planningMs
    if(timePlanning){
      // Both arms have initialized the tokenizer. Alternate the first arm
      // per input and use a fresh per-job measurement cache for every run.
      planningMs = {before:0,after:0}
      const order: boolean[] = rows.length%2 ? [true,false,false,true] : [false,true,true,false]
      for (const next of order) {
        const start = performance.now()
        const repeat = next ? run(projected,nextVersion) : run(baseline,baseVersion)
        planningMs[next?'after':'before'] += (performance.now()-start)/2
        assert.equal(repeat.prompt,next?after.prompt:before.prompt)
      }
    }
    assert.deepEqual(unpackGuideData(after.data),projected)
    assert.equal(before.budget.reservedOutput,after.budget.reservedOutput)
    assert(!before.budget.fits || after.budget.fits)
    if(compareV3){
      // Reconstruct from the v2 snapshot. The sole admitted difference is
      // replacing an aggregate's body with its authenticated reference.
      const restore=(packet:any,original:any)=>({...packet,sources:packet.sources.map((s:any,i:number)=>{
        if(!s.contentOmitted)return s
        const {contentOmitted,...metadata}=s, {content,...expected}=original.sources[i]
        assert.equal(s.kind,'aggregate')
        assert.equal(guideHash(content),s.hash)
        assert.deepEqual(metadata,expected)
        return original.sources[i]
      })})
      const restored=structuredClone(projected)
      if(restored.packet)restored.packet=restore(restored.packet,baseline.packet)
      for(const [i,unit] of restored.units.entries())if(unit.data.packet)unit.data.packet=restore(unit.data.packet,baseline.units[i].data.packet)
      assert.deepEqual(restored,baseline)
    }
    const pinpointed = (projected as any).units.filter((u:any)=>u.data.rejectedSourceQuantity).length
    rows.push({stage,key,attempts,recordedVisible:visible,schemaTokens,before:before.budget.visibleTokens,after:after.budget.visibleTokens,change:after.budget.visibleTokens-before.budget.visibleTokens,pinpointed,...planningMs?{planningMs}:{}})
  }
  writeFileSync(output,JSON.stringify({jobId,comparison:compareV3?'v2-v3':'v1-v2',selection:exactStage?'all attempts in '+exactStage:'median visible tokens by stage, batch descriptors only',calibration:'cold for both arms',rows,excluded},null,2),{flag:'wx'})
  console.log(JSON.stringify({jobId,rows:rows.length,excluded:excluded.length}))
} finally { archive.close() }
