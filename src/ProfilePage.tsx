import { useEffect, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import { MAX_PROFILE_COUNT, PROFILE_FIELDS, PROFILE_PATHS, PROFILE_TABLES, profileClient, validateProfileField } from './profiles';
import type { ProfileKind, ProfileRow } from './profiles';
import './officeLunch.css';

type Client = NonNullable<ReturnType<typeof profileClient>>;
type Values = Record<string, string>;

function ProfileAuth({ client, kind }: { client: Client; kind: ProfileKind }) {
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const email = String(form.get('email')).trim();
    const password = String(form.get('password'));
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (creating) {
        const { data, error } = await client.auth.signUp({
          email, password,
          options: { emailRedirectTo: new URL(PROFILE_PATHS[kind], window.location.origin).href },
        });
        if (error) throw error;
        if (!data.session) {
          setNotice('Check your email to confirm your account. Open the link in this browser, then sign in if prompted.');
        }
      } else {
        const { error } = await client.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Please try again.';
      setError(`${creating ? 'Couldn’t create your account' : 'Couldn’t sign in'}. ${message}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="office-panel profile-panel" onSubmit={submit}>
      <h2>{creating ? 'Create an account' : 'Sign in'}</h2>
      <p>Sign in to save and edit your profile.</p>
      <fieldset className="office-fields" disabled={busy}>
        <div className="office-field">
          <label htmlFor="profile-auth-email">Account email</label>
          <input id="profile-auth-email" name="email" type="email" autoComplete="email" required />
        </div>
        <div className="office-field">
          <label htmlFor="profile-auth-password">Password</label>
          <input id="profile-auth-password" name="password" type="password"
            autoComplete={creating ? 'new-password' : 'current-password'} minLength={creating ? 6 : undefined} required />
        </div>
        <div className="office-receipt-actions office-full-width">
          <button className="office-button" type="submit">{busy ? 'Please wait…' : creating ? 'Create account' : 'Sign in'}</button>
          <button className="office-button profile-secondary" type="button" onClick={() => {
            setCreating(!creating);
            setNotice('');
            setError('');
          }}>{creating ? 'Use an existing account' : 'Create an account'}</button>
        </div>
      </fieldset>
      {notice && <p role="status">{notice}</p>}
      {error && <p className="office-alert" role="alert">{error}</p>}
    </form>
  );
}

function ProfileForm({ client, kind, userId }: { client: Client; kind: ProfileKind; userId: string }) {
  const [values, setValues] = useState<Values>({});
  const [errors, setErrors] = useState<Values>({});
  const [status, setStatus] = useState<'loading' | 'load-error' | 'ready' | 'saving' | 'saved' | 'save-error'>('loading');
  const [loadAttempt, setLoadAttempt] = useState(0);
  const fields = PROFILE_FIELDS[kind];
  const table = PROFILE_TABLES[kind];

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const { data, error } = await client.from(table)
          .select(fields.map((field) => field.name).join(',')).eq('user_id', userId)
          .abortSignal(controller.signal).maybeSingle();
        if (error) throw error;
        if (controller.signal.aborted) return;
        const row = data as Record<string, unknown> | null;
        setValues(Object.fromEntries(fields.map(({ name }) => [name, String(row?.[name] ?? '')])));
        setStatus('ready');
      } catch {
        if (!controller.signal.aborted) setStatus('load-error');
      }
    }
    void load();
    return () => controller.abort();
  }, [client, fields, loadAttempt, table, userId]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status === 'saving') return;
    const invalid: Values = {};
    const row: ProfileRow = { user_id: userId };
    for (const field of fields) {
      const value = (values[field.name] ?? '').trim();
      const error = validateProfileField(field, value);
      if (error) invalid[field.name] = error;
      row[field.name] = value ? field.type === 'number' ? Number(value) : value : null;
    }
    setErrors(invalid);
    const firstError = Object.keys(invalid)[0];
    if (firstError) {
      document.getElementById(firstError)?.focus();
      return;
    }

    setStatus('saving');
    try {
      const { error } = await client.from(table).upsert(row, { onConflict: 'user_id' });
      if (error) throw error;
      setStatus('saved');
    } catch {
      setStatus('save-error');
    }
  }

  if (status === 'loading') return <p role="status">Loading profile…</p>;
  if (status === 'load-error') {
    return (
      <div className="office-panel profile-panel">
        <p className="office-alert" role="alert">Your profile couldn’t be loaded.</p>
        <button className="office-button" type="button" onClick={() => {
          setStatus('loading');
          setLoadAttempt((attempt) => attempt + 1);
        }}>Retry loading</button>
      </div>
    );
  }

  return (
    <form className="office-panel profile-panel" onSubmit={save} noValidate>
      <fieldset className="office-fields" disabled={status === 'saving'}>
        {fields.map((field) => {
          const error = errors[field.name];
          const input = {
            id: field.name,
            value: values[field.name] ?? '',
            maxLength: field.maxLength,
            required: field.required,
            'aria-invalid': error ? true : undefined,
            'aria-describedby': error ? `${field.name}-error` : undefined,
            onChange(event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) {
              const value = event.currentTarget.value;
              setValues((previous) => ({ ...previous, [field.name]: value }));
              setErrors((previous) => ({ ...previous, [field.name]: '' }));
              setStatus('ready');
            },
          };
          return (
            <div key={field.name} className={`office-field${field.type === 'textarea' ? ' office-full-width' : ''}`}>
              <label htmlFor={field.name}>{field.label}{field.required ? '' : ' (optional)'}</label>
              {field.type === 'textarea' ? <textarea {...input} rows={3} /> : (
                <input {...input} type={field.type ?? 'text'} min={field.min}
                  max={field.type === 'number' ? MAX_PROFILE_COUNT : undefined} />
              )}
              {error && <p id={`${field.name}-error`} className="office-field-error">{error}</p>}
            </div>
          );
        })}
        <div className="office-receipt-actions office-full-width">
          <button className="office-button" type="submit">{status === 'saving' ? 'Saving…' : 'Save profile'}</button>
        </div>
      </fieldset>
      {status === 'saving' && <p role="status">Saving your profile…</p>}
      {status === 'saved' && <p role="status">Profile saved.</p>}
      {status === 'save-error' && <p className="office-alert" role="alert">Your profile couldn’t be saved. Try Save profile again.</p>}
    </form>
  );
}

function ProfileAccount({ client, kind }: { client: Client; kind: ProfileKind }) {
  const [session, setSession] = useState<Session | null>();
  const [signOutError, setSignOutError] = useState(false);

  useEffect(() => {
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => subscription.unsubscribe();
  }, [client]);

  if (session === undefined) return <p role="status">Checking sign-in…</p>;
  if (!session) return <ProfileAuth client={client} kind={kind} />;

  return (
    <>
      <div className="profile-account">
        <p>Signed in as {session.user.email}</p>
        <button className="office-button profile-secondary" type="button" onClick={async () => {
          setSignOutError(false);
          try {
            const { error } = await client.auth.signOut({ scope: 'local' });
            if (error) setSignOutError(true);
          } catch {
            setSignOutError(true);
          }
        }}>Sign out</button>
      </div>
      {signOutError && <p className="office-alert" role="alert">Couldn’t sign out. Try again.</p>}
      <ProfileForm key={session.user.id} client={client} kind={kind} userId={session.user.id} />
    </>
  );
}

function ProfilePage({ kind }: { kind: ProfileKind }) {
  const client = profileClient();
  return (
    <div className="office-page">
      <header className="office-header">
        <div className="office-shell">
          <a className="wordmark" href="/">Meet_My_Ammu</a>
          <a className="office-back" href="/">Back to home</a>
        </div>
      </header>
      <main className="office-shell office-main">
        <div className="office-intro">
          <h1>{kind === 'cook' ? 'Join as a cook' : 'Register your office'}</h1>
          <p>{kind === 'cook' ? 'Save your contact details, service area and lunch capacity.' : 'Save your organization and lunch contact details.'}</p>
        </div>
        {client ? <ProfileAccount client={client} kind={kind} /> : (
          <p className="office-alert" role="alert">Profile sign-in is unavailable in this environment.</p>
        )}
      </main>
    </div>
  );
}

export function CookProfilePage() {
  return <ProfilePage kind="cook" />;
}

export function OfficeProfilePage() {
  return <ProfilePage kind="office" />;
}
