import Link from 'next/link';
import AuthConfirmForm from '@/components/AuthConfirmForm';
import { safeAuthNext } from '@/lib/auth-navigation';
export default async function ConfirmEmail(
  props: { searchParams: Promise<Record<string, string | string[] | undefined>> }
) {
  const searchParams = await props.searchParams;
  const token = typeof searchParams.token_hash === 'string' && searchParams.token_hash.length <= 512 ? searchParams.token_hash : '';
  const type = typeof searchParams.type === 'string' && ['email','signup','recovery','email_change'].includes(searchParams.type) ? searchParams.type : '';
  const next = safeAuthNext(typeof searchParams.next === 'string' ? searchParams.next : null);
  const recovery = type === 'recovery';
  return <main style={{ maxWidth:480, margin:'10vh auto', padding:24 }}><Link href="/">Lokals Maps</Link><h1 style={{ font: 'var(--type-page)' }}>{recovery ? 'Recupera la password' : 'Conferma la tua email'}</h1>{token && type ? <><p>{recovery ? 'Continua per scegliere una nuova password.' : 'Conferma per completare l’accesso e tornare al sito.'}</p><AuthConfirmForm token={token} type={type} next={next} label={recovery ? 'Continua' : 'Conferma email'} /></> : <p>Il link non è completo. Richiedine uno nuovo dalla <Link href="/map?auth=1">schermata di accesso</Link>.</p>}</main>;
}
