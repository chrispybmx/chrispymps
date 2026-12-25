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
  const cut = active ? 'var(--black)' : 'currentColor';
  return (
    <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill={active ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      {name === 'map' && <><path d="M3 6.5v13l6-3 6 3 6-3v-13l-6 3-6-3-6 3Z" /><path d="M9 3.5v13M15 6.5v13" stroke={cut} /></>}
      {name === 'saved' && <path d="M20.5 4.9a5.3 5.3 0 0 0-7.5 0l-1 1-1-1a5.3 5.3 0 0 0-7.5 7.5L12 20.8l8.5-8.4a5.3 5.3 0 0 0 0-7.5Z" />}
      {name === 'discover' && <><circle cx="12" cy="12" r="9" /><path d="m15.8 8.2-2.2 5.4-5.4 2.2 2.2-5.4 5.4-2.2Z" stroke={cut} fill={active ? cut : 'none'} /></>}
      {name === 'profile' && <><circle cx="12" cy="8" r="4" /><path d="M4.5 20.5c0-3.9 3.4-6.5 7.5-6.5s7.5 2.6 7.5 6.5Z" /></>}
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
        /* Font di sistema: San Francisco su iPhone e Mac */
        .mobile-bnav { --font-nav: -apple-system, BlinkMacSystemFont, system-ui, 'Segoe UI', Roboto, sans-serif; }
        .mobile-bnav {
          position: fixed;
          bottom: 0; left: 0; right: 0;
          height: calc(60px + env(safe-area-inset-bottom, 0px));
          padding-bottom: env(safe-area-inset-bottom, 0px);
          background: var(--black);

          border-top: 1px solid rgba(255,255,255,0.06);
          display: flex;
          align-items: center;
          justify-content: space-around;
          z-index: 45;
        }
        @media (min-width: 768px) {
          .mobile-bnav { display: none !important; }
        }
        .mobile-bnav .mbn-link {
          position: relative;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 4px;
          height: 100%;
          min-width: 0;
          text-decoration: none;
          color: var(--gray-400);
          font-family: var(--font-nav);
          font-size: .75rem;
          font-weight: 500;
          line-height: 1.2;
          letter-spacing: 0;
          flex: 1;
          padding: 0;
          transition: color .15s ease;
          -webkit-tap-highlight-color: transparent;
          touch-action: manipulation;
          border: none;
          background: none;
          cursor: pointer;
        }
        /* Dove sei: bianco, icona piena e tacca. Il tassello arancione resta solo l'azione. */
        .mobile-bnav .mbn-link.active { color: var(--bone); font-weight: 600; }
        .mobile-bnav .mbn-link.active::before {
          content: '';
          position: absolute;
          top: -1px; left: 50%;
          width: 24px; height: 2px;
          margin-left: -12px;
          border-radius: 0 0 2px 2px;
          background: var(--orange);
        }
        .mobile-bnav .mbn-add { color: var(--bone); font-weight: 600; opacity: 1; }
        .mbn-icon {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 48px;
          height: 28px;
          border-radius: 8px;
          transition: transform .12s cubic-bezier(.22, 1, .36, 1);
        }
        .mbn-add .mbn-icon { background: var(--orange); color: var(--black); }
        .mbn-link:active .mbn-icon { transform: scale(.94); }
        @media (prefers-reduced-motion: reduce) {
          .mobile-bnav .mbn-link, .mbn-icon { transition: none; }
          .mbn-link:active .mbn-icon { transform: none; }
        }
        .mobile-bnav .mbn-link:focus-visible { outline: 2px solid var(--orange); outline-offset: -4px; border-radius: 8px; }
      `}</style>

      <nav className="mobile-bnav" aria-label={text('Navigazione principale', 'Main navigation')}>

        {/* MAPPA */}
        <Link href="/map" className={`mbn-link${isMap ? ' active' : ''}`} aria-current={isMap ? 'page' : undefined} aria-label={text('Mappa', 'Map')}>
          <span className="mbn-icon"><NavIcon name="map" active={isMap} /></span>
          {text('Mappa', 'Map')}
        </Link>

        {/* SALVATI */}
        <Link href="/preferiti" className={`mbn-link${isSaved ? ' active' : ''}`} aria-current={isSaved ? 'page' : undefined} aria-label={text('Spot salvati', 'Saved spots')}>
          <span className="mbn-icon"><NavIcon name="saved" active={isSaved} /></span>
          {text('Salvati', 'Saved')}
        </Link>

        {/* AGGIUNGI: stessa riga degli altri, tassello arancione dietro al + */}
        <button type="button" className="mbn-link mbn-add" disabled={!interactive} onClick={handleAdd} aria-haspopup="dialog" aria-label={text('Aggiungi spot', 'Add spot')}>
          <span className="mbn-icon"><MapIcon name="plus" size={20} /></span>
          {text('Aggiungi', 'Add')}
        </button>

        {/* SCOPRI */}
        <Link href="/scopri" className={`mbn-link${isScopri ? ' active' : ''}`} aria-current={isScopri ? 'page' : undefined} aria-label={text('Scopri spot', 'Discover spots')}>
          <span className="mbn-icon"><NavIcon name="discover" active={isScopri} /></span>
          {text('Scopri', 'Discover')}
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
          {text('Profilo', 'Profile')}
        </button>

      </nav>
    </>
  );
}
