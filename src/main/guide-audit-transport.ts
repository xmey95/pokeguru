import type {GuideTransportVersion} from './guide-transport-selection'
import {auditSourceQuantities, missingAuditQuoteValue} from './guide-audit-source-quantities'
import {guideHash,type GuidePacket} from './matchup-guide-packet'

// Pinpoint the rejected witness using the same numeric parser as the reader.
// The original quote and rejection remain in previousInvalid. No replacement
// evidence or verdict is inferred from a failed response.
function rejectedSourceQuantity(data: any) {
  const previous = data.previousInvalid
  if (data.reviewProtocol !== 4 || previous?.message !== missingAuditQuoteValue ||
      !data.reviewedHash || previous.raw?.reviewedHash !== data.reviewedHash || !Array.isArray(data.targets)) return
  for (const target of data.targets) {
    const annotations = previous.raw.targets?.[target.key]?.annotations
    if (!Array.isArray(annotations) || !Array.isArray(target.spans)) continue
    for (const item of annotations) {
      if (item?.kind !== 'source' || !Number.isSafeInteger(item.declaredCount) ||
          typeof item.source?.quote !== 'string' || typeof item.source.id !== 'string' ||
          !target.spans.some((span: {id:string}) => span.id === item.spanId)) continue
      const quantitiesInQuote = auditSourceQuantities(item.source.quote)
      if (!quantitiesInQuote.includes(item.declaredCount)) {
        return {targetKey:target.key, spanId:item.spanId, sourceId:item.source.id, declaredCount:item.declaredCount, quantitiesInQuote}
      }
    }
  }
}

/** Quantitative critics receive the complete frozen packet, tasks, windows,
 * measures and prior feedback. Their output contract already carries each
 * unit's reviewSchema. Only elide it after matching the exact schema by ID.
 * The logical request and the descriptor used by the local reader stay whole.
 */
export function auditTransportData(stage: string, data: any, batchSchema: any): unknown {
  if (stage !== 'review-premise-audit-language' || !Array.isArray(data?.units) || !data.units.length) return data
  const branches = batchSchema?.properties?.units?.items?.anyOf
  if (!Array.isArray(branches) || branches.length !== data.units.length) return data
  const schemas = new Map(branches.map(branch => [branch?.properties?.unitId?.const, branch?.properties?.response]))
  if (schemas.size !== branches.length) return data
  const units = []
  for (const unit of data.units) {
    const schema = schemas.get(unit?.unitId)
    if (typeof unit?.unitId !== 'string' || !schema || !unit?.data?.reviewSchema || JSON.stringify(schema) !== JSON.stringify(unit.data.reviewSchema)) return data
    schemas.delete(unit.unitId)
    const {reviewSchema, ...facts} = unit.data
    const rejected = rejectedSourceQuantity(facts)
    units.push({...unit, data: rejected ? {...facts, rejectedSourceQuantity: rejected} : facts})
  }
  // These three outer fields are coaching suggestions added by prepareData.
  // The quantitative reader uses the original cards/rules and exact ledger
  // delivered inside the packet and each unit, including on retries.
  const {developmentCandidates, ourCapabilities, opponentCapabilities, ...context} = data
  return {...context, units}
}

// Tournament observations cannot supply a printed quantity or establish a
// board position. Keep their identifiers (also valid as names), provenance
// and digest. Lists, card/rule text, corrections and retry evidence stay whole.
function physicalEvidence(packet: GuidePacket) {
  let changed = false
  const sources = packet.sources.map(source => {
    if (source?.kind !== 'aggregate' || typeof source.content !== 'string' ||
        source.content.length < 256 || guideHash(source.content) !== source.hash) return source
    const {content, ...metadata} = source
    changed = true
    return {...metadata, contentOmitted: true}
  })
  return changed ? {...packet, sources} : packet
}

export function guideTransportData(version: GuideTransportVersion|undefined, stage: string, data: any, schema: object): any {
  if (version === undefined || version === 1) return data
  const projected: any = auditTransportData(stage,data,schema)
  if (version === 2) return projected
  const numericAudit = stage === 'review-premise-audit-language' && projected !== data
  const positionRepair = stage === 'segments-finite-position-repair'
  if ((!numericAudit && !positionRepair) || !Array.isArray(projected?.packet?.sources) || !Array.isArray(projected.units) || !projected.units.length) return projected
  const prefix = numericAudit ? 'review-premise-audit-language-' : 'segment-position-repair-'
  if (!projected.units.every((u:any) => typeof u?.stage === 'string' && u.stage.startsWith(prefix) && Array.isArray(u.data?.packet?.sources))) return projected
  const packet = physicalEvidence(projected.packet)
  const units = projected.units.map((unit:any) => {
    const childPacket = unit.data.packet === projected.packet ? packet : physicalEvidence(unit.data.packet)
    return childPacket === unit.data.packet ? unit : {...unit, data:{...unit.data, packet:childPacket}}
  })
  return {...projected, packet, units}
}
