import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronRight, Mountain, Stamp, ListChecks } from 'lucide-react';
import checklists from '../donnees/checklists.json';

/* ════════════════════════════════════════════════════════════════════
   CHECKLISTS — route /planification/checklists
   Liste des checklists (donnees/checklists.json). L'avancement n'est
   affiché que dans le détail de chaque checklist.
   Les cases cochées sont dans la table Dexie `checklistCoches`
   (id = "<checklist>:<item>"), donc incluses dans les sauvegardes.
   ════════════════════════════════════════════════════════════════════ */

export const ICONES_CHECKLIST = { trek: Mountain, frontiere: Stamp };

export function nbItems(checklist) {
  return checklist.sections.reduce((n, s) => n + s.items.length, 0);
}

export default function Checklists() {
  const navigate = useNavigate();

  return (
    <div className="p-4 pb-10">
      <button onClick={() => navigate('/planification')} className="flex items-center gap-2 text-terra-500 mb-4">
        <ArrowLeft className="w-4 h-4" strokeWidth={2} />
        <span className="text-sm">Retour</span>
      </button>

      <h1 className="text-3xl font-serif font-semibold text-terra-900 leading-tight">Checklists</h1>
      <p className="text-sm text-terra-muted italic mt-0.5 mb-5">Pour ne rien oublier avant de partir</p>

      <div className="flex flex-col gap-3">
        {checklists.map((c) => {
          const Icone = ICONES_CHECKLIST[c.icone] || ListChecks;
          return (
            <Link
              key={c.id}
              to={`/planification/checklists/${c.id}`}
              className="flex items-center gap-3 bg-terra-100 border border-terra-border rounded-2xl p-3.5 shadow-sm active:bg-terra-200/60"
            >
              <div className="w-11 h-11 rounded-xl bg-terra-500/12 flex items-center justify-center shrink-0">
                <Icone className="w-5 h-5 text-terra-500" strokeWidth={1.9} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-serif text-lg text-terra-900 leading-tight">{c.titre}</div>
                <div className="text-[11px] text-terra-muted leading-tight mt-0.5">{c.sousTitre}</div>
              </div>
              <ChevronRight className="w-4 h-4 text-terra-muted/60 shrink-0" strokeWidth={2} />
            </Link>
          );
        })}
      </div>
    </div>
  );
}
