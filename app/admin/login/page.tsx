const ERROR_MESSAGES: Record<string, string> = {
  wrong: 'Password errata.',
  rate: 'Troppi tentativi. Riprova tra qualche minuto.',
  missing: 'Password mancante.',
};

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error: errorKey } = await searchParams;
  const error = errorKey ? ERROR_MESSAGES[errorKey] ?? 'Errore sconosciuto.' : '';

  return (
    <div style={{
      height: '100dvh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'var(--black)',
      padding: 20,
    }}>
      <div style={{ width: '100%', maxWidth: 360 }}>
        <h1 style={{
          fontFamily: 'var(--font-mono)',
          fontSize: 28,
          color: 'var(--orange)',
          textAlign: 'center',
          marginBottom: 32,
        }}>
          Admin<br />
          <span style={{ fontSize: 14, color: 'var(--gray-400)' }}>Chrispy Maps</span>
        </h1>

        <form action="/api/admin/login" method="POST" className="vhs-card" style={{ padding: 24 }}>
          <div style={{ marginBottom: 16 }}>
            <label style={{
              display: 'block',
              fontFamily: 'var(--font-mono)',
              fontSize: 12, color: 'var(--gray-400)',
              
              marginBottom: 6,
            }}>
              Password
            </label>
            <input
              type="password"
              name="password"
              className="input-vhs"
              placeholder="••••••••"
              autoComplete="current-password"
              required
            />
          </div>

          {error && (
            <p style={{
              color: 'var(--orange)',
              fontFamily: 'var(--font-mono)',
              fontSize: 13, marginBottom: 12,
            }}>
              {error}
            </p>
          )}

          <button
            type="submit"
            className="btn-primary"
            style={{ width: '100%', justifyContent: 'center' }}
          >
            Accedi
          </button>
        </form>
      </div>
    </div>
  );
}
