/** Offline paired replay. Pick the median historical size in every batch stage
 * before examining the savings. Rebuild the structured-output schema from the
 * paid child descriptors and reconcile its token count with the original plan.
 */
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {writeFileSync} from 'node:fs'
import {AiEvidenceArchive} from '../src/main/ai-evidence-archive'
import {guideTransportData} from '../src/main/guide-audit-transport'
import {guideTransportVersion, type GuideTransportVersion} from '../src/main/guide-transport-selection'
import {createGuideRequestPlanner, localGuideTokens, unpackGuideData, GUIDE_WIRE_INSTRUCTIONS} from '../src/main/guide-request-budget'
import {GUIDE_WIRE_V2_INSTRUCTIONS} from '../src/main/guide-wire-data'
import {GUIDE_WIRE_V3_INSTRUCTIONS, GUIDE_WIRE_V4_INSTRUCTIONS} from '../src/main/guide-wire-dense'
import {prepareGuideSegmentBatch} from '../src/main/guide-segment-batch'
import {assertGuideSchemaBudget, encodeResourceGuideSchema} from '../src/main/guide-schema-encoding'
import {guideHash} from '../src/main/matchup-guide-packet'

const [file, jobId, output, ...options] = process.argv.slice(2)
const compareV3 = options.includes('--v2-v3')
const compareV4 = options.includes('--v3-v4')
const allBatches = options.includes('--all-batches')
const timePlanning = options.includes('--time-planning')
const stagesRequested = options.filter(s => !s.startsWith('--'))
const [exactStage] = stagesRequested
const flags = new Set(['--v2-v3','--v3-v4','--time-planning','--all-batches'])
if (!file || !jobId || !output || stagesRequested.length > 1 || (allBatches && exactStage) ||
    (compareV3 && compareV4) || options.some(s => s.startsWith('--') && !flags.has(s))) {
  throw Error('Usage: guide-token-replay database jobId new-output.json [stage-to-replay-in-full | --all-batches] [--v2-v3 | --v3-v4] [--time-planning]')
}

// Compare the actual wire contract to the native batch, including property and
// branch order. Only schema positions can be references. Data literals are opaque.
function assertWireSchema(native: any, wire: any): void {
  const {$defs, ...body} = wire
  function compare(expected: any, actual: any): void {
    if (actual.$ref) {
      assert.deepEqual(Object.keys(actual), ['$ref'])
      assert(actual.$ref.startsWith('#/$defs/'))
      return compare(expected, $defs[actual.$ref.slice(8)])
    }
    assert.deepEqual(Object.keys(actual), Object.keys(expected))
    for (const key of Object.keys(expected)) {
      if (key === 'properties') {
        assert.deepEqual(Object.keys(actual[key]), Object.keys(expected[key]))
        for (const name of Object.keys(expected[key])) compare(expected[key][name], actual[key][name])
      } else if (['anyOf','oneOf','allOf'].includes(key)) {
        assert.equal(actual[key].length, expected[key].length)
        expected[key].forEach((value: any, i: number) => compare(value, actual[key][i]))
      } else if (['items','additionalProperties'].includes(key) && typeof expected[key] === 'object') {
        compare(expected[key], actual[key])
      } else assert.deepEqual(actual[key], expected[key])
    }
  }
  compare(native, body)
}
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
    const chosen = allBatches ? attempts : exactStage ? (exactStage===stage?attempts:[]) : [attempts[Math.floor(attempts.length/2)]]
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
    const encodeSchema = (v4: boolean) => encodeResourceGuideSchema(rawSchema, v4 ? 4 : 3)
    const schema = encodeSchema(false)
    const nextSchema = compareV4 ? encodeSchema(true) : schema
    if (compareV4) assertWireSchema(rawSchema, nextSchema)
    const original = archive.value<any>('guide-prompt', hash).prompt
    assert.equal(guideHash(original), hash)
    const marker = '\n\nDATI CONGELATI:\n', offset = original.indexOf(marker)
    assert(offset >= 0)
    let instructions = original.slice(0,offset)
    for (const suffix of suffixes) if (instructions.endsWith('\n'+suffix)) { instructions=instructions.slice(0,-suffix.length-1); break }
    const archived = guideTransportData(archivedVersion,stage,data,rawSchema)
    assert.equal(JSON.stringify(unpackGuideData(JSON.parse(original.slice(offset+marker.length)))), JSON.stringify(archived))
    const schemaTokens = localGuideTokens(JSON.stringify(schema))
    assert.equal(localGuideTokens(original) + ((archivedVersion ?? 0) >= 4 ? localGuideTokens(JSON.stringify(encodeSchema(true))) : schemaTokens), visible)
    if (compareV4) {
      // Some old attempts predate strict-schema enforcement. Record a
      // pre-existing rejection only when both transports reject it identically.
      try { assertGuideSchemaBudget(schema) } catch (error) {
        if (!(error instanceof Error) || !error.message.includes('trasporto strict')) throw error
        assert.throws(() => assertGuideSchemaBudget(nextSchema), {message: error.message})
        excluded.push({stage,key,reason:'historical schema rejected by both strict validators'})
        continue
      }
      assertGuideSchemaBudget(nextSchema)
    }
    const budget = archive.value<any>('guide-token-plan',key)
    // Both arms use identical cold calibration, original units and reserve.
    const baseVersion = compareV4?3:compareV3?2:1, nextVersion = compareV4?4:compareV3?3:2
    const baseline = guideTransportData(baseVersion,stage,data,rawSchema)
    const projected = guideTransportData(nextVersion,stage,data,rawSchema)
    if (compareV4) assert.deepEqual(baseline, projected)
    const run = (input:unknown,version:GuideTransportVersion,wireSchema:object) => createGuideRequestPlanner(true,version)(stage,instructions,input,wireSchema,[],budget.remainingCalls,budget.reservedCalls,budget.units,true,true,true,true)
    const before = run(baseline,baseVersion,schema)
    const after = run(projected,nextVersion,nextSchema)
    let planningMs
    if(timePlanning){
      // Both arms have initialized the tokenizer. Alternate the first arm
      // per input and use a fresh per-job measurement cache for every run.
      planningMs = {before:0,after:0}
      const order: boolean[] = rows.length%2 ? [true,false,false,true] : [false,true,true,false]
      for (const next of order) {
        const start = performance.now()
        const wireSchema = compareV4 ? encodeSchema(next) : schema
        const repeat = next ? run(projected,nextVersion,wireSchema) : run(baseline,baseVersion,wireSchema)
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
    rows.push({stage,key,attempts,recordedVisible:visible,schemaTokens,...compareV4?{nextSchemaTokens:localGuideTokens(JSON.stringify(nextSchema))}:{},before:before.budget.visibleTokens,after:after.budget.visibleTokens,change:after.budget.visibleTokens-before.budget.visibleTokens,pinpointed,...planningMs?{planningMs}:{}})
  }
  writeFileSync(output,JSON.stringify({jobId,comparison:compareV4?'v3-v4':compareV3?'v2-v3':'v1-v2',selection:allBatches?'all attempts with batch descriptors':exactStage?'all attempts in '+exactStage:'median visible tokens by stage, batch descriptors only',calibration:'cold for both arms',rows,excluded},null,2),{flag:'wx'})
  console.log(JSON.stringify({jobId,rows:rows.length,excluded:excluded.length}))
} finally { archive.close() }
