import { Link } from 'react-router-dom';
import { ArrowLeft, ChevronRight, Puzzle, Ban, Spade, Swords, History, Grid3x3, Bomb, Drama, Crosshair, FlaskConical } from 'lucide-react';

/* ════════════════════════════════════════════════════════════════════
   ÉCRAN « JEUX »  — route /jeux/mini-jeux
   ──────────────────────────────────────────────────────────────────
   • Fichier conservé sous MiniJeux.jsx (pour éviter la collision avec
     Jeux.jsx, le hub principal désormais titré "Divertissement") mais
     affiché comme "Jeux" dans l'app.
   • Ajoute une entrée ici à chaque nouveau petit jeu (mots croisés,
     memory, pendu…).
   ════════════════════════════════════════════════════════════════════ */

const JEUX = [
  {
    id: 'cartes', titre: 'Jeux de cartes', to: '/jeux/mini-jeux/cartes', Icone: Spade,
    desc: 'Cuarenta, Truco et plus — les règles à portée de main.',
    categorie: true, nb: 4,
  },
  {
    id: 'taquin', titre: 'Taquin', to: '/jeux/mini-jeux/taquin', Icone: Puzzle,
    desc: 'Reconstitue l’image en faisant glisser les pièces.',
  },
  {
    id: 'tabou', titre: 'Tabou', to: '/jeux/mini-jeux/tabou', Icone: Ban,
    desc: 'Fais deviner un mot sans utiliser les mots interdits.',
  },
  {
    id: 'duel-vocabulaire', titre: 'Duelo de vocabulario', to: '/jeux/mini-jeux/duel-vocabulaire', Icone: Swords,
    desc: 'Duel de vocabulaire — le premier à sécher a perdu.',
  },
  {
    id: 'bomba', titre: 'Bomba', to: '/jeux/mini-jeux/bomba', Icone: Bomb,
    desc: 'Un mot qui contient la syllabe, chacun son tour.',
  },
  {
    id: 'escenarios', titre: 'Escenarios', to: '/jeux/mini-jeux/escenarios', Icone: Drama,
    desc: 'Des scènes à jouer en espagnol, du garage au délire.',
  },
  {
    id: 'timeline', titre: 'Timeline', to: '/jeux/mini-jeux/timeline', Icone: History,
    desc: 'Replace les événements au bon endroit de la frise.',
  },
  {
    id: 'wordle', titre: 'Wordle', to: '/jeux/mini-jeux/wordle', Icone: Grid3x3,
    desc: 'Un mot espagnol par jour, à trouver en 6 essais.',
  },
  {
    id: 'killer', titre: 'Killer', to: '/jeux/mini-jeux/killer', Icone: Crosshair,
    desc: 'Deux missions secrètes chacun, chaque semaine.',
  },
  {
    id: 'alchimie', titre: 'Alchimie andine', to: '/jeux/mini-jeux/alchimie', Icone: FlaskConical,
    desc: 'Combine les éléments, de l’eau jusqu’au Machu Picchu.',
  },
];

export default function MiniJeux() {
  return (
    <div className="fond-carte relative min-h-full overflow-hidden">
      <div className="vignette-carte" aria-hidden="true" />

      {/* En-tête */}
      <div className="relative px-5 pt-5 pb-1">
        <Link to="/jeux" aria-label="Retour"
              className="inline-flex w-[38px] h-[38px] rounded-full items-center justify-center bg-[rgba(255,250,235,0.45)] border border-parchemin-bordure">
          <ArrowLeft className="w-5 h-5 text-encre-douce" strokeWidth={1.9} />
        </Link>
        <h1 className="font-serif uppercase tracking-[2px] text-[24px] text-encre font-semibold text-center -mt-6">Jeux</h1>
        <p className="text-center text-[12.5px] text-sepia mt-0.5">Des jeux courts pour patienter</p>
      </div>

      {/* Liste des jeux */}
      <div className="relative px-[18px] pt-4 pb-6 flex flex-col gap-3">
        {JEUX.map(({ id, titre, desc, to, Icone, categorie, nb }) => (
          <Link key={id} to={to}
                className={categorie
                  ? 'flex gap-3.5 items-center bg-jeu-minijeux/10 border-2 border-dashed border-jeu-minijeux/50 rounded-2xl p-4 transition-transform duration-200 hover:-translate-y-0.5'
                  : 'flex gap-3.5 items-center bg-parchemin-carte border border-parchemin-bordure rounded-2xl p-4 shadow-[0_4px_12px_rgba(60,40,20,0.12)] transition-transform duration-200 hover:-translate-y-0.5'}>
            <div className={categorie
                  ? 'shrink-0 w-11 h-11 rounded-full flex items-center justify-center bg-jeu-minijeux text-creme'
                  : 'shrink-0 w-11 h-11 rounded-full flex items-center justify-center bg-[#5a4a36]/10 border border-parchemin-bordure'}>
              <Icone className={categorie ? 'w-5 h-5' : 'w-5 h-5 text-sepia'} strokeWidth={1.8} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="font-serif text-[16px] leading-tight text-encre font-semibold m-0">{titre}</h3>
                {categorie && (
                  <span className="shrink-0 text-[9.5px] font-semibold uppercase tracking-wide text-jeu-minijeux bg-jeu-minijeux/15 rounded-full px-2 py-0.5">
                    {nb} jeux
                  </span>
                )}
              </div>
              <p className="text-[11.5px] text-encre-douce mt-1 leading-snug">{desc}</p>
            </div>
            <ChevronRight className={categorie ? 'self-center shrink-0 w-5 h-5 text-jeu-minijeux/60' : 'self-center shrink-0 w-5 h-5 text-encre/40'} strokeWidth={2} />
          </Link>
        ))}
      </div>
    </div>
  );
}