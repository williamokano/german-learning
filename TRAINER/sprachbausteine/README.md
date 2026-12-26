# Sprachbausteine-Simulation

Eigene Übungstexte in den Formaten der telc-Prüfung Deutsch B1 (keine Originaltexte).
Seite: `/trainer/sprachbausteine/`, Code: `web/src/core/engine/trainers/sprachbausteine.ts`.

| Datei | Format |
|---|---|
| `teil1.txt` | Text mit 10 Lücken, je 3 Möglichkeiten |
| `teil2.txt` | Text mit 10 Lücken, 15 Wörter zur Wahl, 5 bleiben übrig |

```
== id | A2 oder B1 | privat, halbformell oder formell | Titel
Text mit {1} bis {10}, Leerzeile = neuer Absatz.

1 skill | Lösung | falsch, falsch | Erklärung        (Teil 1)
1 skill | Lösung | Erklärung                         (Teil 2)
+ wort, wort, wort, wort, wort                       (Teil 2: die 5 übrigen Wörter)
```

- `id` ist der Schlüssel des Fortschritts und darf sich nicht mehr ändern.
- Skills: `praeposition`, `konnektor`, `artikel`, `pronomen`, `verbform`, `adverb`, `wortschatz`.
- Teil 1: Am Satzanfang alle drei Möglichkeiten groß schreiben. Teil 2: Wörter immer so, wie sie mitten im
  Satz stehen; am Satzanfang schreibt die Seite sie selbst groß.
- Erklärung: ein Satz, der die Regel nennt; `**x**` = fett.
- **Nur eine Lösung darf möglich sein.** In Teil 2 jedes der 15 Wörter in jede der 10 Lücken einsetzen und lesen.
  Umstandswörter wie *auch*, *schon*, *gern* passen fast überall: nur nehmen, wenn die Lücke fest ist
  (*nicht nur …, sondern auch*). Der Test prüft nur das Mechanische.
