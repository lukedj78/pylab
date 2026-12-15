"use client";

import { useState } from "react";
import { SessionExpiredDialog } from "@/components/pylab/session-expired-dialog";
import { Button } from "@/components/ui/button";
import { MilestoneStamp } from "@/components/ui/milestone-stamp";
import { NumberRoll } from "@/components/ui/number-roll";
import { Trail, type TrailLabels } from "@/components/ui/trail";
import { WeekHistory } from "@/components/ui/week-history";

// PyLab's own components (the kit gaps of DESIGN.md) on mock data, in each of their states. They hold no words of
// their own, so the words here are the showcase's: no database, no translation namespace.

const MODULES = [
  { id: "m1", title: "Variabili e tipi", status: "done", fill: 100 },
  { id: "m2", title: "Condizioni", status: "done", fill: 100 },
  { id: "m3", title: "Cicli", status: "current", fill: 40 },
  { id: "m4", title: "Funzioni", status: "upcoming", fill: 0 },
  { id: "m5", title: "Liste e dizionari", status: "upcoming", fill: 0 },
] as const;

const STATUS = { done: "Fatto", current: "In corso", upcoming: "Prossimo" } as const;

const trailLabels = (done: number): TrailLabels => ({
  eyebrow: "Percorso P2",
  summary: `${done} moduli su ${MODULES.length} · esame P2 alla fine`,
  list: "Moduli del percorso",
  exam: "Esame",
  examSr: "Esame P2",
  lesson: (position, of) => `Lezione ${position} di ${of}`,
  status: (status) => STATUS[status],
});

const WEEKS = [
  { key: "w1", state: "met", label: "Settimana 1: obiettivo raggiunto" },
  { key: "w2", state: "partial", label: "Settimana 2: a metà" },
  { key: "w3", state: "none", label: "Settimana 3: nessuna sessione" },
  { key: "w4", state: "met", label: "Settimana 4: obiettivo raggiunto" },
  { key: "w5", state: "met", label: "Settimana 5: obiettivo raggiunto" },
  { key: "w6", state: "current", label: "Questa settimana" },
] as const;

const LEGEND = [
  { state: "met", label: "Raggiunto" },
  { state: "partial", label: "A metà" },
  { state: "none", label: "Nessuna" },
  { state: "current", label: "Questa settimana" },
] as const;

function Specimen({ name, source, children }: { name: string; source: string; children: React.ReactNode }) {
  return (
    <div className="grid min-w-0 content-start gap-3">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h3 className="m-0 font-mono text-caption uppercase tracking-[0.18em] text-muted-foreground">{name}</h3>
        <code className="font-mono text-xs text-subtle-foreground">{source}</code>
      </div>
      {children}
    </div>
  );
}

export function PylabComponents() {
  const [count, setCount] = useState(7);
  const [percent, setPercent] = useState(42);
  const [sessionOpen, setSessionOpen] = useState(false);

  return (
    <div className="grid gap-12">
      <Specimen name="MilestoneStamp" source="components/ui/milestone-stamp.tsx">
        <div className="grid gap-6 sm:grid-cols-3">
          <MilestoneStamp
            icon="play"
            title="Primo codice eseguito"
            description="Esegui il tuo primo programma."
            state="earned"
            stateLabel="ottenuto"
            date="Nuovo · 12 dic"
          />
          <MilestoneStamp
            icon="refresh-cw"
            title="5 ripassi"
            description="Completa 5 sessioni di ripasso."
            state="progress"
            stateLabel="in corso"
            progress={{ done: 3, total: 5 }}
          />
          <MilestoneStamp
            icon="graduation-cap"
            title="Livello superato"
            description="Supera l'esame del tuo livello."
            state="todo"
            stateLabel="non ancora"
          />
        </div>
        <div className="flex flex-wrap gap-6">
          <MilestoneStamp icon="zap" title="Al primo colpo" state="earned" date="3 dic" size="sm" />
          <MilestoneStamp
            icon="calendar"
            title="3 sessioni"
            state="progress"
            progress={{ done: 2, total: 3 }}
            size="sm"
          />
          <MilestoneStamp icon="link" title="4 settimane di fila" state="todo" size="sm" />
        </div>
      </Specimen>

      <Specimen name="Trail" source="components/ui/trail.tsx">
        <Trail modules={MODULES} lesson={{ position: 2, of: 5 }} labels={trailLabels(2)} />
        <Trail
          modules={MODULES.map((entry) => ({ ...entry, status: "done" as const, fill: 100 }))}
          lesson={null}
          labels={trailLabels(MODULES.length)}
          examDone
        />
      </Specimen>

      <Specimen name="WeekHistory" source="components/ui/week-history.tsx">
        <WeekHistory weeks={WEEKS} aria-label="Ultime settimane" />
        <WeekHistory weeks={WEEKS} size="md" legend={LEGEND} aria-label="Ultime settimane, con legenda" />
      </Specimen>

      <Specimen name="NumberRoll" source="components/ui/number-roll.tsx">
        <div className="flex flex-wrap items-center gap-6">
          <span className="text-heading">
            <NumberRoll value={count} />
          </span>
          <span className="text-heading">
            <NumberRoll text={`${percent}%`} />
          </span>
          <Button variant="secondary" size="sm" onClick={() => setCount((value) => value + 1)}>
            +1
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setPercent(Math.floor(Math.random() * 101))}>
            Percentuale a caso
          </Button>
        </div>
      </Specimen>

      <Specimen name="SessionExpiredDialog (X6)" source="components/pylab/session-expired-dialog.tsx">
        <div>
          <Button variant="secondary" onClick={() => setSessionOpen(true)}>
            Apri la sessione scaduta
          </Button>
        </div>
        <SessionExpiredDialog open={sessionOpen} onSignedIn={() => setSessionOpen(false)} />
      </Specimen>
    </div>
  );
}
