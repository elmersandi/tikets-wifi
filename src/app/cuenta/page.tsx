'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, LogOut, Download, Upload, Lock, Mail } from 'lucide-react';
import { db, hashPassword, type CuentaLocal } from '@/lib/dexie';
import { exportBackup, importBackup } from '@/lib/sync';

const SESSION_KEY = 'activeLocalAccountEmail';

export default function CuentaPage() {
  const router = useRouter();
  const [cuentaActiva, setCuentaActiva] = useState<CuentaLocal | null>(null);
  const [modo, setModo] = useState<'login' | 'registro'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;

    async function cargarSesion() {
      const savedEmail = localStorage.getItem(SESSION_KEY);
      if (!savedEmail) {
        if (active) setCuentaActiva(null);
        return;
      }

      const encontrada = await db.cuentas
        .where('email')
        .equals(savedEmail.toLowerCase().trim())
        .first();

      if (!active) return;
      if (encontrada) {
        setCuentaActiva(encontrada);
      } else {
        localStorage.removeItem(SESSION_KEY);
        setCuentaActiva(null);
      }
    }

    void cargarSesion();
    return () => {
      active = false;
    };
  }, []);

  async function handleRegistro(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMensaje(null);

    const emailNorm = email.trim().toLowerCase();
    if (!emailNorm || !emailNorm.includes('@')) {
      setError('Ingresa un correo electrónico válido.');
      return;
    }

    if (password.length < 4) {
      setError('La contraseña debe tener al menos 4 caracteres.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Las contraseñas no coinciden.');
      return;
    }

    setLoading(true);
    try {
      const duplicada = await db.cuentas.where('email').equals(emailNorm).first();
      if (duplicada) {
        setError('Este correo ya está registrado. Cambia a "Iniciar sesión".');
        return;
      }

      const now = new Date().toISOString();
      const passwordHash = await hashPassword(password);

      const nuevaCuenta: CuentaLocal = {
        uuid: crypto.randomUUID(),
        email: emailNorm,
        passwordHash,
        creadoEn: now,
        updatedAt: now,
      };

      await db.cuentas.add(nuevaCuenta);
      setPassword('');
      setConfirmPassword('');
      setModo('login');
      setMensaje(
        `Cuenta registrada con ${emailNorm}. Ahora inicia sesión para entrar al dashboard.`
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMensaje(null);

    const emailNorm = email.trim().toLowerCase();
    if (!emailNorm || !password) {
      setError('Ingresa tu correo y contraseña.');
      return;
    }

    setLoading(true);
    try {
      const cuenta = await db.cuentas.where('email').equals(emailNorm).first();
      if (!cuenta) {
        setError('No existe una cuenta con ese correo. Regístrate primero.');
        return;
      }

      const incomingHash = await hashPassword(password);
      if (incomingHash !== cuenta.passwordHash) {
        setError('Contraseña incorrecta.');
        return;
      }

      localStorage.setItem(SESSION_KEY, cuenta.email);
      setCuentaActiva(cuenta);
      setPassword('');
      router.push('/');
    } finally {
      setLoading(false);
    }
  }

  function handleCerrarSesion() {
    localStorage.removeItem(SESSION_KEY);
    setCuentaActiva(null);
    setModo('login');
    setPassword('');
    setConfirmPassword('');
    setMensaje('Sesión cerrada en este dispositivo.');
  }

  async function handleExportar() {
    setError(null);
    const json = await exportBackup();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `respaldo-tickets-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setMensaje('Respaldo local exportado en formato JSON.');
  }

  async function handleImportar(e: React.ChangeEvent<HTMLInputElement>) {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      await importBackup(text);
      setMensaje('Respaldo restaurado en este dispositivo.');
    } catch {
      setError('No se pudo importar el archivo. Verifica que sea un JSON válido.');
    }
  }

  return (
    <main className="p-4 space-y-5">
      <header className="border-b border-slate-300 pb-3">
        <h1 className="text-xl font-bold text-slate-900">Cuenta Local</h1>
        <p className="text-xs text-slate-600">
          Acceso por correo y contraseña guardado solo en este dispositivo
        </p>
      </header>

      {mensaje && (
        <div className="border border-slate-800 bg-slate-900 text-white rounded-md p-3 text-xs font-medium">
          {mensaje}
        </div>
      )}

      {error && (
        <div className="border border-red-400 bg-red-50 text-red-900 rounded-md p-3 text-xs font-medium">
          {error}
        </div>
      )}

      {cuentaActiva ? (
        <section className="border border-slate-300 rounded-md p-4 bg-slate-50 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-slate-700">
                <CheckCircle2 className="w-3.5 h-3.5 text-slate-900" />
                Sesión iniciada
              </span>
              <h2 className="text-base font-bold text-slate-900 mt-0.5 break-all">
                {cuentaActiva.email}
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Registrada el:{' '}
                {new Date(cuentaActiva.creadoEn).toLocaleDateString('es-PE')}
              </p>
            </div>

            <button
              type="button"
              onClick={handleCerrarSesion}
              className="flex items-center gap-1 border border-slate-400 bg-white px-2.5 py-1.5 rounded-md text-xs font-semibold text-slate-800 hover:bg-slate-100 shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              Cerrar sesión
            </button>
          </div>

          <button
            type="button"
            onClick={() => router.push('/')}
            className="w-full bg-slate-900 text-white font-semibold py-2.5 rounded-md text-sm"
          >
            Ir al Dashboard
          </button>
        </section>
      ) : (
        <section className="border border-slate-300 rounded-md p-4 bg-slate-50 space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setModo('login');
                setError(null);
              }}
              className={`py-2 px-3 rounded-md text-xs font-bold border ${
                modo === 'login'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-800 border-slate-300'
              }`}
            >
              Iniciar sesión
            </button>
            <button
              type="button"
              onClick={() => {
                setModo('registro');
                setError(null);
              }}
              className={`py-2 px-3 rounded-md text-xs font-bold border ${
                modo === 'registro'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-800 border-slate-300'
              }`}
            >
              Registrarse
            </button>
          </div>

          <form
            onSubmit={modo === 'registro' ? handleRegistro : handleLogin}
            className="space-y-3"
          >
            <div>
              <label
                htmlFor="cuenta-email"
                className="block text-xs font-semibold text-slate-800 mb-1"
              >
                Correo electrónico
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                <input
                  id="cuenta-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tucorreo@ejemplo.com"
                  className="w-full border border-slate-400 rounded-md pl-9 pr-3 py-2 bg-white text-sm text-slate-900"
                  required
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="cuenta-password"
                className="block text-xs font-semibold text-slate-800 mb-1"
              >
                Contraseña
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                <input
                  id="cuenta-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 4 caracteres"
                  className="w-full border border-slate-400 rounded-md pl-9 pr-3 py-2 bg-white text-sm text-slate-900"
                  required
                />
              </div>
            </div>

            {modo === 'registro' && (
              <div>
                <label
                  htmlFor="cuenta-confirm-password"
                  className="block text-xs font-semibold text-slate-800 mb-1"
                >
                  Confirmar contraseña
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                  <input
                    id="cuenta-confirm-password"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repite tu contraseña"
                    className="w-full border border-slate-400 rounded-md pl-9 pr-3 py-2 bg-white text-sm text-slate-900"
                    required
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-slate-900 text-white font-semibold py-2.5 rounded-md text-sm disabled:opacity-50"
            >
              {loading
                ? 'Procesando…'
                : modo === 'registro'
                ? 'Crear cuenta'
                : 'Entrar al dashboard'}
            </button>
          </form>
        </section>
      )}

      <section className="border border-slate-300 rounded-md p-4 bg-white space-y-2.5">
        <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800">
          Copia de seguridad local
        </h3>
        <p className="text-xs text-slate-600">
          Guarda o restaura un archivo JSON con tus bloques y ventas en este equipo.
        </p>
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={handleExportar}
            className="flex items-center justify-center gap-1.5 border border-slate-400 bg-slate-100 text-slate-900 py-2 px-3 rounded-md text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar JSON
          </button>
          <label className="flex items-center justify-center gap-1.5 border border-slate-400 bg-white text-slate-900 py-2 px-3 rounded-md text-xs font-semibold cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            Importar JSON
            <input
              type="file"
              accept="application/json"
              onChange={handleImportar}
              className="hidden"
            />
          </label>
        </div>
      </section>
    </main>
  );
}