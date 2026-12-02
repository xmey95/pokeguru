# Prevenire le correzioni al primo tentativo

## Dove si ripeteva il lavoro

I tre archivi di guide approvate contengono 130 tentativi di revisione quantitativa e 127 esiti di unità disponibili. Il primo tentativo è quello con `retryOrdinal=0`. La tabella usa il verdetto registrato all’epoca. Una richiesta di revisione con una prova valida è un esito utile del critico.

| Archivio | Primi tentativi con esito | Pass | Revisione motivata | Risposta invalida |
| --- | ---: | ---: | ---: | ---: |
| Crustle | 24 | 22 | 2 | 0 |
| Alakazam | 24 | 18 | 2 | 4 |
| Dhelmise | 51 | 42 | 3 | 6 |
| **Totale** | **99** | **82** | **7** | **10** |

Complessivamente il lettore respinse 29 risposte quantitative, di cui 19 in retry. Le cause principali erano citazioni che non dimostravano la quantità e numeri attribuiti al nome sbagliato. Per esempio, un audit di Alakazam divenne valido quando la risposta associò le cifre di «Stage 1» e «Stage 2» al testo dell’effetto. In un altro caso la risposta corretta chiese una revisione per le quantità prive di prova.

Nel setup di Dhelmise, 24 annotazioni respinte appartengono a tre unità del vecchio protocollo di posizione v1. Ciascuna lascia in campo almeno una copia con danni pari o superiori ai PS effettivi dichiarati. Una singola unità accumulò 20 rifiuti. Quel protocollo precede l’introduzione della risposta esplicita di ricostruzione.

## Cosa riceve ora il modello

La politica v5 vale per i nuovi job creati dall’app. Chi scrive una motivazione verifica i numeri prima di consegnarla, distinguendo il limite stampato di un effetto dalle copie effettivamente disponibili. Il critico riceve istruzioni specifiche per le prove quantitative. Deve rileggere il numero nella citazione, controllare la provenienza di ogni operando e produrre un rilievo motivato se la prova manca. L’app gli indica i target nei quali nessuno span ricade in un nome o ID congelato. L’indicazione identifica il problema in tutti e tre gli originali respinti per un nome errato.

Chi dichiara il turno ricostruisce i danni cumulativi sulla singola copia prima di consegnare l’attacco o l’effetto. La fase di posizione verifica nuovamente danni e PS effettivi. Se la copia doveva già essere KO nel registro congelato, il prompt richiede `rebuild-required`, `positions=null` e la contraddizione che giustifica la ricostruzione.

## Risultati e riproduzione

Nelle 127 revisioni quantitative le istruzioni del critico e il compito dell’unità scendono da 569.164 a 103.626 token (−81,79%). La misura esclude dati, schema e contenitore del batch. Il replay ricostruisce i due prompt con gli stessi target, finestre, fonti e schema e passa la stessa risposta originale a entrambi i lettori. Tutti i 127 esiti coincidono tra le due versioni attuali, inclusi verdetti e messaggi d’errore. Entrambe accettano 112 risposte e ne respingono 15. Quattordici risposte respinte all’epoca risultavano già accettabili nella versione di riferimento APP-266.

Su una nuova guida il campo `firstPass` permette di confrontare le risposte invalide al primo tentativo con le revisioni motivate. Il riferimento storico qui sopra è 10 su 99 per le prime e 7 su 99 per le seconde. Modello, difficoltà del matchup e campione influiscono sul confronto. Questo replay non genera nuove risposte del modello. APP-264 conserva la misura dei retry e dell’uso effettivo alla prossima guida ordinaria.

```text
node node_modules/typescript/bin/tsc -p scripts/guide-phase-profile.tsconfig.json
node .verify/guide-phase-profile/scripts/guide-prompt-replay.js <sourcePath> <jobId> <nuovo-report.json>
```

Il comando usa Node 24, apre il database in sola lettura e verifica le identità dei descrittori e degli esiti. Usare percorso e job dei manifest di approvazione di Crustle, Alakazam e Dhelmise.
