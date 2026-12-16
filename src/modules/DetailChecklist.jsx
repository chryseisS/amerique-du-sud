import { useParams, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, Check, RotateCcw, ListChecks } from 'lucide-react';
import { db } from '../db';
import checklists from '../donnees/checklists.json';
import BarreProgression from '../composants/BarreProgression';
import { ICONES_CHECKLIST, nbItems } from './Checklists';

/* ════════════════════════════════════════════════════════════════════
   DÉTAIL D'UNE CHECKLIST — route /planification/checklists/:id
   Toucher une ligne coche / décoche. « Tout décocher » remet la liste
   à zéro pour le prochain départ.
   ════════════════════════════════════════════════════════════════════ */

export default function DetailChecklist() {
  const { id } = useParams();
  const navigate = useNavigate();
  const checklist = checklists.find((c) => c.id === id);

  const coches = useLiveQuery(
    () => db.checklistCoches.where('id').startsWith(`${id}:`).primaryKeys(),
    [id],
    []
  );
  const cochesSet = new Set(coches);

  if (!checklist) {
    return (
      <div className="p-4">
        <button onClick={() => navigate('/planification/checklists')} className="flex items-center gap-2 text-terra-500 mb-4">
          <ArrowLeft className="w-4 h-4" strokeWidth={2} />
          <span className="text-sm">Retour</span>
        </button>
        <p className="text-terra-muted">Checklist introuvable.</p>
      </div>
    );
  }

  const total = nbItems(checklist);
  const fait = checklist.sections.reduce(
    (n, s) => n + s.items.filter((i) => cochesSet.has(`${id}:${i.id}`)).length, 0
  );
  const Icone = ICONES_CHECKLIST[checklist.icone] || ListChecks;

  const basculer = async (itemId) => {
    const cle = `${id}:${itemId}`;
    if (cochesSet.has(cle)) await db.checklistCoches.delete(cle);
    else await db.checklistCoches.put({ id: cle, date: new Date().toISOString() });
  };

  const toutDecocher = async () => {
    if (!fait) return;
    if (!window.confirm(`Décocher les ${fait} éléments de « ${checklist.titre} » ?`)) return;
    await db.checklistCoches.bulkDelete(coches);
  };

  return (
    <div className="pb-10">
      {/* En-tête collant : titre + avancement restent visibles en scrollant */}
      <div className="sticky top-0 z-10 bg-terra-50/95 backdrop-blur px-4 pt-4 pb-3 border-b border-terra-border">
        <button onClick={() => navigate('/planification/checklists')} className="flex items-center gap-2 text-terra-500 mb-3">
          <ArrowLeft className="w-4 h-4" strokeWidth={2} />
          <span className="text-sm">Checklists</span>
        </button>
        <div className="flex items-center gap-2.5">
          <Icone className="w-6 h-6 text-terra-500 shrink-0" strokeWidth={1.9} />
          <h1 className="flex-1 text-2xl font-serif font-semibold text-terra-900 leading-tight">{checklist.titre}</h1>
          <button
            onClick={toutDecocher}
            disabled={!fait}
            className="flex items-center gap-1 text-[11px] text-terra-muted px-2 py-1 rounded-full border border-terra-border disabled:opacity-40"
          >
            <RotateCcw className="w-3 h-3" strokeWidth={2} />Tout décocher
          </button>
        </div>
        <div className="flex items-center gap-2 mt-2.5">
          <BarreProgression
            pct={total ? (fait / total) * 100 : 0}
            className="flex-1 h-2 rounded-full bg-terra-200"
            remplissageClassName={`rounded-full ${fait === total ? 'bg-emerald-700' : 'bg-terra-500'}`}
            delai={0}
            duree={400}
          />
          <span className="text-[11px] text-terra-muted tabular-nums">{fait}/{total}</span>
        </div>
        {fait === total && (
          <p className="text-[11.5px] text-emerald-700 mt-1.5">Tout est prêt, bon départ !</p>
        )}
      </div>

      <div className="px-4 pt-4 flex flex-col gap-5">
        {checklist.sections.map((section) => {
          const faitSection = section.items.filter((i) => cochesSet.has(`${id}:${i.id}`)).length;
          return (
            <div key={section.titre}>
              <div className="flex items-baseline justify-between mb-1.5 px-1">
                <h2 className="text-xs font-medium text-terra-500 uppercase tracking-[0.15em]">{section.titre}</h2>
                <span className="text-[10.5px] text-terra-muted tabular-nums">{faitSection}/{section.items.length}</span>
              </div>
              <div className="bg-terra-100 border border-terra-border rounded-2xl divide-y divide-terra-border/70 overflow-hidden">
                {section.items.map((item) => {
                  const coche = cochesSet.has(`${id}:${item.id}`);
                  return (
                    <button
                      key={item.id}
                      onClick={() => basculer(item.id)}
                      className="w-full flex items-start gap-3 px-3.5 py-3 text-left active:bg-terra-200/50"
                    >
                      <span
                        className={`mt-px w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                          coche ? 'bg-terra-500 border-terra-500' : 'border-terra-muted/50 bg-white'
                        }`}
                      >
                        {coche && <Check className="w-3 h-3 text-white" strokeWidth={3.5} />}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm leading-snug text-terra-900">
                          {item.texte}
                        </span>
                        {item.detail && (
                          <span className="block text-[11px] leading-snug mt-0.5 text-terra-muted">
                            {item.detail}
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
