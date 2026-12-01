# Seconda riduzione dei token di input delle guide

Confronto del 1° dicembre 2026 con la versione APP-263, commit `4c2cc98`. Le misure usano i tre archivi approvati di Crustle, Alakazam e Dhelmise. La nuova versione si attiva alla creazione di un job dall’app. I job precedenti continuano a usare la versione registrata, anche dopo un’interruzione.

## Dove si risparmia

Il controllo quantitativo ammette citazioni di carte e regole, saldi delle liste, misure e fatti di turno. La riparazione della posizione ricostruisce danni, condizioni e modificatori dei PS a partire dal registro e dalle carte presenti. Entrambe le fasi ricevevano anche l’intero aggregato dei tornei. Nel pacchetto di Dhelmise questo campo comprende 59.986 caratteri.

Ora queste due fasi ricevono ID, tipo, etichetta, URL e impronta SHA-256 dell’aggregato. L’app controlla l’impronta prima di omettere il testo e lo segnala nel prompt e nell’archivio della richiesta. Gli aggregati sotto 256 caratteri o con impronta discordante conservano il testo. La proiezione riguarda il pacchetto esterno e quello di ogni singola unità. Le carte con errata, le regole, le liste esatte, le prove di calcolo e il feedback originale sono disponibili integralmente. Le fasi strategiche continuano a ricevere anche i dati dei tornei.

In tutte le fasi che usano il pianificatore denso, una seconda ottimizzazione individua inizi e finali identici di stringhe diverse. Confronta testi adiacenti dopo l’ordinamento e riusa la codifica a riferimenti già supportata dall’app. Il codec verifica la ricostruzione esatta del JSON. Il planner confronta la nuova rappresentazione anche quando la migliore precedente era il semplice JSON. Un test di regressione copre proprio questo caso. La nuova rappresentazione viene scelta solo quando il conteggio di prompt, istruzioni di decodifica e schema diminuisce e la richiesta rispetta tutti i limiti.

## Confronti offline

| Insieme | Richieste | Input visibile APP-263 | Input visibile APP-265 | Token risparmiati | Riduzione |
| --- | ---: | ---: | ---: | ---: | ---: |
| Mediana di ogni fase batch per guida | 54 | 2.524.521 | 2.445.142 | 79.379 | 3,14% |
| Tutti i controlli quantitativi | 130 | 5.917.524 | 4.633.469 | 1.284.055 | 21,70% |
| Tutte le riparazioni della posizione | 32 | 1.076.946 | 614.363 | 462.583 | 42,95% |

I due insiemi completi sono disgiunti e insieme risparmiano 1.746.638 token visibili su 162 richieste. Cinque di queste richieste rientrano anche nel campione delle mediane. Il campione dà lo stesso peso alle fasi di ciascuna guida e non stima la spesa media per una generazione. Le tre richieste iniziali di piano prive del contenitore batch sono escluse. Su Crustle non sono archiviate riparazioni della posizione.

Nel campione mediano, il solo intervento sull’aggregato risparmia 41.463 token. La condivisione delle parti di testo riduce il totale di altri 37.916. Tutte le 54 mediane migliorano rispetto ad APP-263. Ogni confronto usa le stesse istruzioni, lo stesso schema, la stessa riserva di output e la stessa calibrazione iniziale. Il replay verifica l’identità delle unità e del prompt storico, espande i dati inviati e reinserisce i soli testi degli aggregati dall’originale autenticato. Il risultato deve coincidere interamente con i dati di APP-263.

I tre file di database e i tre report delle guide approvate corrispondono alle impronte registrate all’approvazione. Le misure riguardano il testo che l’app prepara per il modello. Il consumo conteggiato dal provider e il numero di riparazioni di una nuova guida completa richiedono un’osservazione sul prossimo uso ordinario.

Typecheck, compilazione degli strumenti e build di produzione riusciti. La verifica mirata finale ha superato 247 test in 26 file, compresi avvio del flusso dall’app, tre correzioni, approvazione, persistenza, ripresa dopo interruzione, riapertura dei job storici, output e feedback dei controlli quantitativi, vincoli del budget e ricostruzione delle stringhe. Il provider dei test applicativi è sintetico.

Sulle 18 richieste mediane di Dhelmise, la somma dei tempi medi locali del planner passa da 10,902 a 11,244 secondi con tokenizer già inizializzato. Il costo aggiuntivo medio è di 19 ms per richiesta (+3,1%) sul computer di prova. Lo stesso campione passa da 1.007.460 a 961.749 token visibili. Il tempo end-to-end di una guida dipende anche dalle risposte del servizio e dalle riparazioni.

## Riproduzione con Node 24

Dopo aver installato le dipendenze, usare `sourcePath` e `jobId` dei manifest delle tre approvazioni. Ogni output deve avere un nuovo nome. Per le riparazioni usare gli archivi di Alakazam e Dhelmise.

```text
node node_modules/typescript/bin/tsc -p scripts/guide-phase-profile.tsconfig.json
node .verify/guide-phase-profile/scripts/guide-token-replay.js <database> <jobId> <mediane.json> --v2-v3
node .verify/guide-phase-profile/scripts/guide-token-replay.js <database> <jobId> <audit.json> review-premise-audit-language --v2-v3
node .verify/guide-phase-profile/scripts/guide-token-replay.js <database> <jobId> <posizioni.json> segments-finite-position-repair --v2-v3
```

Il flag facoltativo `--time-planning` inizializza entrambe le versioni e misura quattro ripetizioni per input alternando l’ordine ABBA e BAAB fra le richieste. Ogni esecuzione usa un nuovo planner e verifica l’identità del prompt. Il tempo include codifica e conteggio dei token. La lettura dell’archivio, la proiezione delle fonti e la chiamata al provider sono esterne a questa misura.
