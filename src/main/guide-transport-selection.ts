import type {AiEvidenceArchive} from './ai-evidence-archive'
import {guideUntilValidAuthority} from './guide-run-policy'
import {guideHash,type GuidePacket} from './matchup-guide-packet'
import type {AiRunConfig} from '../shared/ai'

const role='guide-transport-selection-v1'
const workflowVersions={'minimum-visible-v1':1,'minimum-visible-v2':2,'minimum-visible-v3':3,'minimum-visible-v4':4,'minimum-visible-v5':5} as const
export type GuideTransportVersion = typeof workflowVersions[keyof typeof workflowVersions]
export type GuideTransportMarker=keyof typeof workflowVersions
export function workflowTransportVersion(marker:unknown){
 return typeof marker==='string' && Object.hasOwn(workflowVersions,marker) ? workflowVersions[marker as GuideTransportMarker] : undefined
}
type Archive=Pick<AiEvidenceArchive,'id'|'projectId'|'values'|'saveValue'>
/** An immutable host policy for new explicit app workflows. Historical jobs
 * keep their exact transport selection, including raw-recovery identities. */
export function hasMinimumGuideTransport(archive:Pick<Archive,'id'|'projectId'|'values'>):boolean{
 return guideTransportVersion(archive) !== undefined
}
export function guideTransportVersion(archive:Pick<Archive,'id'|'projectId'|'values'>):GuideTransportVersion|undefined{
 const rows=[...archive.values<any>(role)];if(!rows.length)return undefined
 const authority=guideUntilValidAuthority(archive),policy=rows[0].value
 if(rows.length!==1||rows[0].key!=='policy'||!authority||!policy||Object.keys(policy).length!==7||!Object.values(workflowVersions).includes(policy.version)||policy.selection!=='minimum-visible'||policy.jobId!==archive.id||policy.projectId!==archive.projectId||policy.packetHash!==authority.packetHash||policy.configHash!==authority.configHash||policy.authorityHash!==guideHash(authority))throw Error('Politica di trasporto della guida alterata o estranea.')
 return policy.version
}
export function pinMinimumGuideTransport(archive:Archive,packet:GuidePacket,config:AiRunConfig,version:GuideTransportVersion=1):void{
 const authority=guideUntilValidAuthority(archive)
 if(!authority||authority.packetHash!==guideHash(packet)||authority.configHash!==guideHash(config))throw Error('Trasporto compatto privo di autorità sulle fonti e sul modello.')
 const existing = guideTransportVersion(archive)
 if (existing === version) return
 if (existing !== undefined) throw Error('Versione del trasporto diversa dalla richiesta iniziale.')
 if([...archive.values('guide-attempt-start')].length)throw Error('Un job storico non può cambiare politica di trasporto.')
 archive.saveValue(role,'policy',{version,selection:'minimum-visible',jobId:archive.id,projectId:archive.projectId,packetHash:authority.packetHash,configHash:authority.configHash,authorityHash:guideHash(authority)})
}
