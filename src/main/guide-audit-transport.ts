import {auditSourceQuantities, missingAuditQuoteValue} from './guide-audit-source-quantities'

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
