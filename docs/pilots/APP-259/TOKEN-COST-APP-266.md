# Quanto pesa lo schema di risposta delle guide

Il confronto usa APP-265 (`355008c`) come riferimento. Ogni richiesta di generazione invia al modello anche uno schema che specifica campi, valori ammessi e limiti della risposta. L’app cercava ripetizioni prima di condividere le parti comuni. Condividendo due strutture uguali, poteva quindi conservare una definizione separata per un vincolo ormai citato una sola volta. Viceversa, limiti brevi come «intero da 1 a 60» si ripetevano per molti campi distinti.

Il trasporto v4 incorpora le definizioni usate una volta, assegna i nomi più corti a quelle più frequenti e valuta se conviene condividere limiti numerici e di testo. Il conteggio finale comprende anche il costo di dichiarare e richiamare le definizioni. L’app adotta la codifica quando i token dello schema diminuiscono, i byte rientrano nella dimensione precedente e i limiti del trasporto sono rispettati. Gli schemi con definizioni proprie seguono il percorso precedente. Un job riaperto usa la versione fissata quando è stato creato.

## Confronto offline

Il replay riapre in sola lettura i tre archivi approvati. Per ciascun tentativo batch ricostruisce le unità e lo schema originale, riconcilia il conteggio con il piano storico e confronta v3 e v4 con la stessa calibrazione iniziale, gli stessi dati e la stessa riserva di output. La verifica risolve ciascun riferimento del nuovo schema e confronta campi, ordine, alternative e valori letterali con il contratto nativo. Sono state verificate le impronte SHA-256 dei tre database e dei tre report approvati.

| Archivio | Richieste confrontate | Input visibile v3 | Input visibile v4 | Token risparmiati | Riduzione |
| --- | ---: | ---: | ---: | ---: | ---: |
| Crustle | 144 | 5.972.986 | 5.914.667 | 58.319 | 0,98% |
| Alakazam | 141 | 6.754.693 | 6.680.440 | 74.253 | 1,10% |
| Dhelmise | 309 | 14.755.937 | 14.644.103 | 111.834 | 0,76% |
| **Totale** | **594** | **27.483.616** | **27.239.210** | **244.406** | **0,89%** |

Il solo schema passa da 3.037.415 a 2.793.009 token (−8,05%). Sul totale, 512 richieste migliorano e 82 hanno lo stesso conteggio. Le 54 richieste mediane usate per APP-265 sono un sottoinsieme del totale e passano da 2.445.142 a 2.417.423 token (−1,13%). Le riduzioni maggiori in valore assoluto riguardano il controllo quantitativo (68.153 token su 130 richieste), la revisione dei casi (52.538 su 23) e la revisione della guida (52.497 su 23).

Dei 598 tentativi storici, i tre piani iniziali usano un formato diverso dal batch. Entrambi i validatori respingono inoltre lo schema storico del tentativo 081 di Crustle (`metadata-finite-cases`). Il replay registra queste quattro esclusioni. Le misure riguardano l’input che l’app prepara sullo stesso insieme di tentativi. I token fatturati, gli eventuali retry e il tempo end-to-end di una nuova guida restano da osservare in APP-264.

La suite mirata ha superato 95 test in 13 file. Le verifiche finali di schema, scelta del trasporto e recupero raw hanno superato 21 test in quattro di quei file. Sei ulteriori test del flusso applicativo coprono, con provider sintetico, l’avvio di un nuovo job, tre riparazioni, l’approvazione, la persistenza e la ripresa dopo una pausa. Typecheck, compilazione del replay e build di produzione riusciti.

Sulle 18 richieste mediane di Dhelmise la preparazione locale dello schema e del prompt passa da 8,612 a 8,732 secondi complessivi, circa 6,7 ms in più per richiesta (+1,4%) in questa misurazione. Il confronto usa quattro ripetizioni per richiesta alternando l’ordine ABBA e BAAB, con tokenizer e cache dello schema già inizializzati e un nuovo planner per ciascuna ripetizione. Gli input visibili di questo sottoinsieme passano da 961.749 a 953.769 token.

## Riproduzione con Node 24

I manifest di approvazione contengono `sourcePath` e `jobId`. Usare un file nuovo per ciascuna esecuzione.

```text
node node_modules/typescript/bin/tsc -p scripts/guide-phase-profile.tsconfig.json
node .verify/guide-phase-profile/scripts/guide-token-replay.js <database> <jobId> <batch.json> --v3-v4 --all-batches
node .verify/guide-phase-profile/scripts/guide-token-replay.js <database-Dhelmise> <jobId> <mediane-tempi.json> --v3-v4 --time-planning
```
