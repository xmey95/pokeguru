# Perché le guide consumano token e quanto riduce la correzione

Analisi del 1° dicembre 2026 sul ramo `dev` al commit `6c9e40e`. I tre archivi provengono da guide approvate e includono riprese ed evoluzioni del protocollo. Le impronte SHA-256 dei tre database e dei tre report di guida coincidono con quelle delle approvazioni.

## Dove sono andati i token

| Archivio | Tentativi | Invii registrati | Usage disponibili | Token di input | Token di output | Tentativi con almeno un’unità in retry |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Crustle | 146 | 140 | 136 | 7.761.430 | 210.324 | 24 |
| Alakazam | 142 | 138 | 137 | 9.364.309 | 239.324 | 36 |
| Dhelmise | 310 | 305 | 301 | 20.393.279 | 392.707 | 43 |
| **Totale** | **598** | **583** | **574** | **37.519.018** | **842.355** | **103** |

L’input rappresenta il 97,8% dei token registrati. I 601.472 token di input in cache sono già inclusi. Per 24 tentativi manca lo usage. Sugli stessi 574 tentativi misurati, prompt e schema contano localmente 31.034.147 token con `o200k_base`. I contatori di turno superano questo valore di 6.484.871 token. L’archivio non permette di attribuire integralmente la differenza alle singole componenti del servizio né di ricostruire una fattura.

La costruzione dei segmenti e la critica delle premesse assorbono insieme 22.162.400 token di input, il 59,1% del totale. La sola verifica quantitativa delle motivazioni compare in 130 tentativi e pesa 8.091.960 token di input sui 127 con usage. Il runner avvia un processo Codex effimero con schema di risposta per ogni richiesta. Ogni nuovo controllo o riparazione riceve di nuovo il contesto necessario a quel passaggio. Solo 4 dei 583 invii hanno lo stesso hash del prompt di un invio precedente nello stesso job.

I batch che contengono almeno un retry documentato pesano 6.260.178 token di input osservato. Un batch può includere anche unità al primo tentativo. Le fasi denominate esplicitamente come riparazioni pesano 4.626.403 token e si sovrappongono a questi batch. Sommare le due cifre conterebbe due volte parte del lavoro.

Tra i 101 esiti di unità respinti dal lettore, 24 riguardano il posizionamento di Dhelmise e 29 la verifica quantitativa del linguaggio. Di questi ultimi, 21 segnalano un valore assente dalla citazione. Crustle ha anche dieci rifiuti con lo stesso messaggio generico sulla lunghezza della motivazione. I rifiuti sono esiti di singole unità e possono riguardare versioni storiche diverse. Il numero di tentativi di una futura guida resta da osservare.

## Modifiche alle nuove guide

1. Il planner provava a eliminare le voci inutili dal dizionario dei dati solo dopo il superamento del budget. Ora misura anche la versione ripulita del formato denso già idoneo e la usa quando riduce i token. Il codec confronta il JSON espanso con l’originale. Anche gli input al di sotto del limite possono così costare meno.
2. Il critico quantitativo riceveva due volte il contratto di risposta, nel campo dati `reviewSchema` e nello schema strutturato del provider. L’app controlla la corrispondenza esatta per identificativo di ogni unità prima di togliere la copia. Per questa fase esclude anche tre raccolte di suggerimenti tattici derivati. Carte, regole, liste, inventari, finestre, testi integrali, istruzioni e lettore restano disponibili. Il costruttore e il critico tattico continuano a ricevere i propri dati.
3. Quando un audit v4 viene respinto perché la citazione manca della quantità dichiarata, il successivo invio identifica target, annotazione, fonte, quantità dichiarata e numeri che il lettore riconosce nella citazione. Il modello riceve ancora l’intera risposta respinta. Il lettore indipendente verifica le prove della correzione. L’effetto di questo feedback sul numero di tentativi richiede una nuova generazione ordinaria.

La versione del trasporto è fissata alla creazione del job. Stima, invio e recupero della risposta originale usano la stessa versione. I job già avviati mantengono le identità di prompt, schema e cache con cui sono nati.

## Verifica su richieste archiviate

Per ciascun job e per ciascuna fase è stato scelto il prompt mediano per dimensione storica, prima di calcolare il risparmio. Le tre richieste iniziali di piano sono escluse perché prive del contenitore batch. Il campione comprende 18 fasi per guida e 54 richieste in totale. Il confronto usa il planner di `dev` e quello nuovo con la stessa calibrazione iniziale, le stesse unità, istruzioni, riserva e schema di output. La ricostruzione verifica hash del prompt, identità delle unità, dati espansi e conteggio storico di prompt più schema. La calibrazione iniziale può scegliere una rappresentazione diversa da quella ammessa durante il job storico.

| Campione | Richieste | Input visibile prima | Input visibile dopo | Riduzione |
| --- | ---: | ---: | ---: | ---: |
| Crustle | 18 | 751.365 | 702.352 | 6,5% |
| Alakazam | 18 | 880.898 | 814.709 | 7,5% |
| Dhelmise | 18 | 1.103.743 | 1.007.460 | 8,7% |
| **Totale** | **54** | **2.736.006** | **2.524.521** | **7,73%** |

Tutte le 54 richieste migliorano, con un risparmio compreso tra 1.160 e 10.078 token per richiesta. Il campione attribuisce a ogni fase lo stesso peso all’interno di ciascuna guida, indipendentemente da quante volte la fase si è ripetuta nel job.

Il secondo confronto comprende **tutti i 130 tentativi** della verifica quantitativa, inclusi quelli senza usage del provider. Per questi ultimi è disponibile il prompt pianificato. Tutti migliorano rispetto al planner precedente a parità di condizioni.

| Audit quantitativi | Richieste | Input visibile prima | Input visibile dopo | Token risparmiati |
| --- | ---: | ---: | ---: | ---: |
| Crustle | 24 | 999.394 | 838.051 | 161.343 |
| Alakazam | 38 | 2.024.750 | 1.674.734 | 350.016 |
| Dhelmise | 68 | 4.083.420 | 3.404.739 | 678.681 |
| **Totale** | **130** | **7.107.564** | **5.917.524** | **1.190.040 (16,74%)** |

Tre di questi audit sono inclusi anche nel campione mediano. Il nuovo feedback ha individuato l’annotazione precisa in sette unità di retry v4 riprodotte su dati reali. I 21 rifiuti storici appartengono a più versioni e tentativi. I sette casi misurano la disponibilità della diagnosi sul successivo prompt compatibile, senza ipotizzare un risparmio di chiamate.

Typecheck, compilazione degli strumenti e build di produzione riusciti. La suite mirata ha superato 225 test in 23 file. Comprende l’azione ordinaria con provider sintetico, tre correzioni successive, approvazione, persistenza, riapertura, ripresa dopo interruzione, identità del trasporto v1, controlli quantitativi, vincoli del budget e recupero delle risposte. Nel primo giro una nuova fixture non generava voci di dizionario eliminabili. Il test finale copre sia il caso di parità sia un pacchetto con risparmio effettivo.

## Riproduzione

Con Node 24 e le dipendenze del progetto installate, eseguire i comandi seguenti per ciascuna approvazione. I percorsi di output devono essere nuovi. I primi due argomenti corrispondono a `sourcePath` e `jobId` nel manifest dell’approvazione.

```text
node node_modules/typescript/bin/tsc -p scripts/guide-phase-profile.tsconfig.json
node .verify/guide-phase-profile/scripts/guide-phase-profile.js <database> <jobId> <storico.json>
node .verify/guide-phase-profile/scripts/guide-token-replay.js <database> <jobId> <campione.json>
node .verify/guide-phase-profile/scripts/guide-token-replay.js <database> <jobId> <audit.json> review-premise-audit-language
```

Il replay apre i database in sola lettura. Non sono state acquistate nuove risposte. Il confronto misura l’input visibile necessario a richieste equivalenti. Consumo del provider per una nuova guida completa, numero finale di correzioni e qualità delle nuove risposte restano da misurare sul primo uso reale.
