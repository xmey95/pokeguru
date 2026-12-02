import {unpackGuideDataV3} from './guide-wire-dense'

type Piece = string | {fragment: string}

// For routine requests use only literal prefixes/suffixes already shared
// by sorted neighbours. This avoids searching every fragment in every text.
function sharedEdges(strings: Set<string>) {
  const edges = (suffix: boolean) => {
    const result = new Map<string,string>()
    const rows = [...strings].map(text => ({text, key: suffix ? text.split('').reverse().join('') : text}))
    rows.sort((a,b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0)
    for (let i=1; i<rows.length; i++) {
      const previous = rows[i-1], current = rows[i]
      let length = 0
      while (length < previous.key.length && length < current.key.length && previous.key[length] === current.key[length]) length++
      if (length < 32) continue
      const fragment = suffix ? previous.text.slice(-length) : previous.text.slice(0,length)
      for (const {text} of [previous,current]) {
        if (length > (result.get(text)?.length ?? 0)) result.set(text,fragment)
      }
    }
    return result
  }
  const prefixes = edges(false), suffixes = edges(true)
  return (text:string):Piece[] => {
    let prefix = prefixes.get(text) ?? '', suffix = suffixes.get(text) ?? ''
    if (prefix.length + suffix.length > text.length) {
      if (prefix.length >= suffix.length) suffix = ''
      else prefix = ''
    }
    const middle = text.slice(prefix.length,text.length-suffix.length)
    const parts: Piece[] = []
    if (prefix) parts.push({fragment:prefix})
    if (middle) parts.push(middle)
    if (suffix) parts.push({fragment:suffix})
    return parts
  }
}

function sharedSubstrings(strings: Set<string>){
 const candidates=new Set<string>()
 const find=(rows:string[],reverse:boolean)=>{rows.sort();for(let i=1;i<rows.length;i++){const a=rows[i-1],b=rows[i];let n=0;while(n<a.length&&n<b.length&&a[n]===b[n])n++;if(n>=32)candidates.add(reverse?a.slice(0,n).split('').reverse().join(''):a.slice(0,n))}}
 find([...strings],false);find([...strings].map(s=>s.split('').reverse().join('')),true)
 const ranked=[...candidates].map(text=>({text,count:[...strings].filter(s=>s.includes(text)).length})).filter(v=>v.count>=2).sort((a,b)=>(b.text.length-12)*(b.count-1)-(a.text.length-12)*(a.count-1))
 const fragments:string[]=[];for(const r of ranked)if(!fragments.some(f=>f.includes(r.text)))fragments.push(r.text)
 return (s:string):Piece[]=>{
  const out:(string|{fragment:string})[]=[];let rest=s
  for(;;){let best=-1,fragment:string|undefined
   for(const f of fragments){const i=rest.indexOf(f);if(i>=0&&(best<0||i<best||i===best&&f.length>fragment!.length)){best=i;fragment=f}}
   if(best<0){if(rest)out.push(rest);break}
   if(best)out.push(rest.slice(0,best));out.push({fragment:fragment!});rest=rest.slice(best+fragment!.length)
  }
  return out
 }
}

/** Both strategies use the same v4 grammar and verify exact expanded bytes.
 * The exhaustive legacy search remains available at the hard input limit. */
export function shareGuideDataText(value:any, edgesOnly=false):unknown{
 if(value?.encoding!=='pg-json-dag-4')throw Error('Condivisione del testo disponibile soltanto per dati v4.')
 const original=JSON.stringify(unpackGuideDataV3(value)),strings=new Set<string>()
 const visit=(v:any):void=>{if(typeof v==='string'&&v.length>=40)strings.add(v);else if(Array.isArray(v))v.forEach(visit);else if(v&&typeof v==='object')Object.values(v).forEach(visit)}
 visit(value.root);value.dictionary.forEach(visit)
 const pieces=edgesOnly?sharedEdges(strings):sharedSubstrings(strings)
 const dictionary=[...value.dictionary],ids=new Map<string,number>(),ref=(s:string)=>{if(!ids.has(s)){ids.set(s,dictionary.length);dictionary.push(s)}return -ids.get(s)!-1}
 const transform=(v:any):any=>{
  if(typeof v==='string'&&v.length>=40){const p=pieces(v);if(!p.some(p=>typeof p!=='string'))return v;const out=p.map(p=>typeof p==='string'?p:ref(p.fragment));return out.length===1?out[0]:['+',...out]}
  if(Array.isArray(v)){
   // Syntax tokens, literal-array escapes and delta-base identifiers retain
   // their role. Only the represented values can be shared as literal text.
   const start=typeof v[0]==='string'&&(['!','?','+','='].includes(v[0])||/^\^\d+$/.test(v[0]))?1:0
   return [...v.slice(0,start),...v.slice(start).map(transform)]
  }
  return v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,transform(x)])):v
 }
 const root=transform(value.root)
 // Newly appended definitions are literal strings, never transformed again:
 // this cannot introduce self references or a cycle of fragment definitions.
 for(let i=0;i<value.dictionary.length;i++)dictionary[i]=transform(value.dictionary[i])
 const result={...value,root,dictionary}
 if(JSON.stringify(unpackGuideDataV3(result))!==original)throw Error('Condivisione del testo non reversibile; nessuna richiesta inviata.')
 return result
}
