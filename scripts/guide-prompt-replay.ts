/** Offline comparison on original unit outcomes. No model invocation. */
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {AiEvidenceArchive} from '../src/main/ai-evidence-archive'
import {auditLanguageRequest} from '../src/main/guide-audit-language-review'
import {countGuideTokens} from '../src/main/guide-token-counter'
import {guideSegmentUnitIdentity} from '../src/main/guide-segment-batch'
import {guideHash} from '../src/main/matchup-guide-packet'
import {guideTransportVersion} from '../src/main/guide-transport-selection'
import {targetsWithoutNameSpans} from '../src/main/guide-quantitative-review-prompt'

const [file, jobId, output] = process.argv.slice(2)
if (!file || !jobId || !output) throw Error('Usage: guide-prompt-replay database jobId new-output.json')
const db = new DatabaseSync(file, {readOnly: true})
const job = db.prepare('SELECT project_id,resource_id FROM ai_jobs WHERE id=?').get(jobId)
db.close()
assert(job)
const archive = new AiEvidenceArchive(file, {id:jobId,projectId:String(job.project_id),resourceId:String(job.resource_id)}, true)
const rows = [], positions = []
try {
  for (const {key, value:outcome} of archive.values<any>('guide-segment-unit-result-v1')) {
    if (outcome.stage !== 'review-premise-audit-language' &&
        !(outcome.stage === 'segments-finite-position-repair' && !outcome.accepted)) continue
    assert.equal(key, guideHash(outcome))
    const saved = archive.value<any>('guide-finite-request-v1', outcome.unitId)?.request
    assert(saved)
    assert.equal(guideSegmentUnitIdentity({...saved,cacheValidation:{id:saved.validationId}}).unitId, outcome.unitId)
    const data = saved.data
    if (outcome.stage === 'segments-finite-position-repair') {
      const positionsById = outcome.raw.positions
      const lethal = data.candidates.filter((p:any) => {
        const row = positionsById?.[p.id]
        return row && row.damage >= p.printedHp + row.hpAdjustment.amount
      }).map((p:any) => p.id)
      positions.push({unitKey:outcome.unitKey, ordinal:outcome.retryOrdinal, protocol:saved.validationId, lethal})
      continue
    }
    assert.equal(saved.validationId, 'guide-finite-audit-language-4')
    const build = (transportVersion:4|5) => auditLanguageRequest(data.targets,data.context,data.contextFacts,
      {scope:data.scope,packet:data.packet,deliveryAuditKey:data.deliveryAuditKey,archive,transportVersion},0,4)
    const before = build(4), after = build(5)
    assert.deepEqual(before.schema, after.schema)
    assert.deepEqual(before.data, after.data)
    assert.equal((after.data as any).reviewedHash, data.reviewedHash)
    const read = (request:typeof before) => {
      try { return {accepted:true, value:request.read(structuredClone(outcome.raw))} }
      catch (error) { return {accepted:false, message:error instanceof Error ? error.message : String(error)} }
    }
    const original = read(before), current = read(after)
    assert.deepEqual(original, current)
    const impossibleName = targetsWithoutNameSpans(data.targets,data.context.cards,data.packet.sources)
      .some(key=>outcome.raw?.targets?.[key]?.annotations?.some((a:any)=>a.kind==='name'))
    const tokens = (request:typeof before) => countGuideTokens(request.instructions) + countGuideTokens(request.task)
    rows.push({unitKey:outcome.unitKey,ordinal:outcome.retryOrdinal,historical:outcome.accepted,
      recordedVerdict:outcome.accepted ? outcome.value.verdict : null,
      historicalReason:outcome.message,current:current.accepted,verdict:current.value?.verdict,impossibleName,
      before:tokens(before),after:tokens(after)})
  }
  const first = rows.filter(row => row.ordinal === 0)
  const firstPass = {outcomes:first.length,invalid:first.filter(row => !row.historical).length,
    pass:first.filter(row => row.recordedVerdict === 'pass').length,revise:first.filter(row => row.recordedVerdict === 'revise').length}
  assert.equal(firstPass.outcomes,firstPass.invalid+firstPass.pass+firstPass.revise)
  writeFileSync(output, JSON.stringify({jobId,transport:guideTransportVersion(archive)??null,firstPass,rows,positions},null,2), {flag:'wx'})
  console.log(JSON.stringify({reviews:rows.length,rejectedPositions:positions.length}))
} finally { archive.close() }
