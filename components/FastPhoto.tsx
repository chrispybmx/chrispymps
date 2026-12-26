import { miniatura } from '@/lib/immagini';

/** Larghezza della foto sulla pagina spot da telefono. La scheda sulla mappa
 *  scarica in anticipo proprio questa, cosi' la pagina la trova pronta. */
export const PAGE_PHOTO = 800;
/** La copertina della scheda sulla mappa: gia' nel telefono quando si apre lo spot. */
export const CARD_PHOTO = 400;

/** Foto che si vede subito: sotto la versione leggera, sopra quella nitida. */
export default function FastPhoto({ url, alt, first }: { url: string; alt: string; first: boolean }) {
  return (
    <span className="cm-fast-photo">
      <img src={miniatura(url, CARD_PHOTO)} alt="" aria-hidden loading={first ? 'eager' : 'lazy'} />
      <img
        src={miniatura(url, PAGE_PHOTO)}
        srcSet={miniatura(url, PAGE_PHOTO) === url ? undefined : `${miniatura(url, PAGE_PHOTO)} ${PAGE_PHOTO}w, ${miniatura(url, 1200)} 1200w`}
        sizes="(max-width: 767px) 66vw, 700px"
        alt={alt}
        loading={first ? 'eager' : 'lazy'}
        fetchPriority={first ? 'high' : 'auto'}
      />
    </span>
  );
}
