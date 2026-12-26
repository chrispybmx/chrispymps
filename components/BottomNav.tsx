'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import MapIcon from '@/components/MapIcon';
import { usePathname, useRouter } from 'next/navigation';
import { useUser } from '@/hooks/useUser';
import { useLanguage } from '@/components/LanguageProvider';
import { useRiderSessions } from '@/components/RiderSessions';

interface BottomNavProps {
  /** Callback per aprire il modal aggiungi spot — opzionale.
   *  Se non fornito, il + naviga su /map?add=1 */
  onAddSpot?: () => void;
  /** Callback per aprire il modal auth (quando utente non loggato tappa profilo) */
  onOpenAuth?: () => void;
}

/** Un solo disegno per le quattro voci: contorno a riposo, pieno quando sei lì. */
function NavIcon({ name, active }: { name: 'map' | 'saved' | 'discover' | 'profile'; active: boolean }) {
  const cut = active ? 'var(--nav-cut)' : 'currentColor';
  return (
    <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill={active ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      {name === 'map' && <><path d="M3 6.5v13l6-3 6 3 6-3v-13l-6 3-6-3-6 3Z" /><path d="M9 3.5v13M15 6.5v13" stroke={cut} /></>}
      {name === 'saved' && <path d="M20.5 4.9a5.3 5.3 0 0 0-7.5 0l-1 1-1-1a5.3 5.3 0 0 0-7.5 7.5L12 20.8l8.5-8.4a5.3 5.3 0 0 0 0-7.5Z" />}
      {name === 'discover' && <><circle cx="12" cy="12" r="9" /><path d="m15.8 8.2-2.2 5.4-5.4 2.2 2.2-5.4 5.4-2.2Z" stroke={cut} fill={active ? cut : 'none'} /></>}
      {name === 'profile' && <><circle cx="12" cy="7.5" r="4.2" /><path d="M3.2 20.5c0-3.9 3.9-6.2 8.8-6.2s8.8 2.3 8.8 6.2Z" /></>}
    </svg>
  );
}

export default function BottomNav({ onAddSpot, onOpenAuth }: BottomNavProps) {
  const { text } = useLanguage();
  const pathname = usePathname();
  const router   = useRouter();
  const user     = useUser(); // undefined=loading, null=guest, UserSession=logged
  const sessions=useRiderSessions();
  const [interactive,setInteractive]=useState(false);
  useEffect(()=>{setInteractive(true);},[]);

  const handleAdd = () => {
    if (onAddSpot) onAddSpot();
    else router.push('/map?add=1');
  };

  const isMap       = (pathname === '/' || !!pathname?.startsWith('/map'));
  const isSaved     = !!pathname?.startsWith('/preferiti');
  const isScopri    = !!pathname?.startsWith('/scopri') || !!pathname?.startsWith('/sfoglia');
  // Solo il proprio profilo: quello di un altro rider non è una voce della barra.
  const ownProfile  = user ? `/u/${user.username}` : null;
  const path        = pathname ?? '';
  const isProfile   = path.startsWith('/impostazioni') || path === '/u/rider_demo'
    || (ownProfile !== null && (path === ownProfile || path.startsWith(`${ownProfile}/`)));

  const openProfile = () => {
    if (sessions?.endpoint === '/api/rider-sessions-preview') router.push('/u/rider_demo');
    else if (ownProfile) router.push(ownProfile);
    else if (onOpenAuth) onOpenAuth(); // non loggato → apri auth modal
    else router.push('/map');
  };
  // Tocco arrivato mentre la sessione si carica: si esegue appena è pronta.
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    if (!waiting || user === undefined) return;
    setWaiting(false);
    openProfile();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting, user]);

  return (
    <>
      <style>{`
        /* Vetro staccato dai bordi: chiaro sulla mappa, scuro sulle pagine nere.
           Cinque caselle uguali da 52x44, 4px intorno e tra loro. Raggi concentrici:
           casella 22 (mezza altezza) + 4 di spazio + 1 di bordo = 27 fuori. */
        .mobile-bnav {
          --nav-ink: var(--bone); --nav-rest: var(--gray-300); --nav-cut: #2b2825; --nav-on: rgba(255,255,255,.14);
          position: fixed;
          left: 50%;
          transform: translateX(-50%);
          bottom: max(10px, calc(env(safe-area-inset-bottom, 0px) - 12px));
          box-sizing: border-box;
          height: 54px;
          padding: 4px;
          gap: 4px;
          border: 1px solid rgba(255,255,255,.16);
          border-radius: 27px;
          background: rgba(38,35,32,.72);
          -webkit-backdrop-filter: blur(18px) saturate(1.8); backdrop-filter: blur(18px) saturate(1.8);
          box-shadow: 0 4px 18px rgba(0,0,0,.3), inset 0 1px 0 rgba(255,255,255,.12);
          display: flex;
          align-items: center;
          z-index: 45;
        }
        :is(.cm-map-app, .cm-detail-page) .mobile-bnav {
          --nav-ink: #14120f; --nav-rest: #3a362f; --nav-cut: #f4f2ee; --nav-on: rgba(20,18,15,.1);
          border-color: rgba(255,255,255,.8);
          background: rgba(255,255,255,.6);
          box-shadow: 0 4px 18px rgba(20,18,15,.2), inset 0 1px 0 rgba(255,255,255,.8);
        }
        @media (prefers-reduced-transparency: reduce) {
          .mobile-bnav { background: #26231f; }
          :is(.cm-map-app, .cm-detail-page) .mobile-bnav { background: #fff; }
        }
        @media (min-width: 768px) {
          .mobile-bnav { display: none !important; }
        }
        .mobile-bnav .mbn-link {
          position: relative;
          display: flex;
          align-items: center;
          justify-content: center;
          height: 100%;
          width: 52px;
          text-decoration: none;
          color: var(--nav-rest);
          flex: none;
          padding: 0;
          transition: color .15s ease;
          -webkit-tap-highlight-color: transparent;
          touch-action: manipulation;
          border: none;
          background: none;
          cursor: pointer;
        }
        /* Dove sei: icona piena su un fondo appena segnato. L'arancione resta solo l'azione, al centro. */
        .mobile-bnav .mbn-link.active { color: var(--nav-ink); }
        .mbn-link.active .mbn-icon { background: var(--nav-on); }
        .mbn-icon {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 52px;
          height: 44px;
          border-radius: 22px;
          transition: transform .12s cubic-bezier(.22, 1, .36, 1);
        }
        .mbn-add .mbn-icon { background: var(--orange); color: var(--black); }
        .mbn-link:active .mbn-icon { transform: scale(.94); }
        @media (prefers-reduced-motion: reduce) {
          .mobile-bnav .mbn-link, .mbn-icon { transition: none; }
          .mbn-link:active .mbn-icon { transform: none; }
        }
        .mobile-bnav .mbn-link:focus-visible { outline: 2px solid var(--nav-ink); outline-offset: -3px; border-radius: 22px; }
      `}</style>

      <nav className="mobile-bnav" aria-label={text('Navigazione principale', 'Main navigation')}>

        {/* MAPPA */}
        <Link href="/map" className={`mbn-link${isMap ? ' active' : ''}`} aria-current={isMap ? 'page' : undefined} aria-label={text('Mappa', 'Map')}>
          <span className="mbn-icon"><NavIcon name="map" active={isMap} /></span>
        </Link>

        {/* SALVATI */}
        <Link href="/preferiti" className={`mbn-link${isSaved ? ' active' : ''}`} aria-current={isSaved ? 'page' : undefined} aria-label={text('Spot salvati', 'Saved spots')}>
          <span className="mbn-icon"><NavIcon name="saved" active={isSaved} /></span>
        </Link>

        {/* AGGIUNGI: tassello arancione al centro, il nome sta nell'etichetta accessibile */}
        <button type="button" className="mbn-link mbn-add" disabled={!interactive} onClick={handleAdd} aria-haspopup="dialog" aria-label={text('Aggiungi spot', 'Add spot')}>
          <span className="mbn-icon"><MapIcon name="plus" size={24} /></span>
        </button>

        {/* SCOPRI */}
        <Link href="/scopri" className={`mbn-link${isScopri ? ' active' : ''}`} aria-current={isScopri ? 'page' : undefined} aria-label={text('Scopri spot', 'Discover spots')}>
          <span className="mbn-icon"><NavIcon name="discover" active={isScopri} /></span>
        </Link>

        {/* PROFILO: button, perché la sessione arriva dopo */}
        <button
          type="button"
          className={`mbn-link${isProfile ? ' active' : ''}`}
          aria-label={text('Profilo', 'Profile')}
          aria-current={isProfile ? 'page' : undefined}
          aria-busy={waiting || undefined}
          onClick={() => { if (user === undefined) setWaiting(true); else openProfile(); }}
        >
          <span className="mbn-icon"><NavIcon name="profile" active={isProfile} /></span>
        </button>

      </nav>
    </>
  );
}
