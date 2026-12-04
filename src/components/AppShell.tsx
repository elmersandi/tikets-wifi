'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Menu,
  X,
  Ticket,
  Package,
  BarChart3,
  History,
  UserCircle,
  LogOut,
} from 'lucide-react';
import { db, type CuentaLocal } from '@/lib/dexie';

const SESSION_KEY = 'activeLocalAccountEmail';

const NAV_ITEMS = [
  { href: '/', label: 'Vender Tickets', icon: Ticket },
  { href: '/bloques', label: 'Bloques e Inventario', icon: Package },
  { href: '/reportes', label: 'Reportes y Caja', icon: BarChart3 },
  { href: '/historial', label: 'Historial', icon: History },
  { href: '/cuenta', label: 'Mi Cuenta', icon: UserCircle },
];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [cuenta, setCuenta] = useState<CuentaLocal | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    let active = true;

    async function syncSession() {
      const savedEmail = localStorage.getItem(SESSION_KEY);
      if (!savedEmail) {
        if (active) {
          setCuenta(null);
          setCheckingSession(false);
        }
        if (pathname !== '/cuenta') {
          router.replace('/cuenta');
        }
        return;
      }

      const found = await db.cuentas
        .where('email')
        .equals(savedEmail.toLowerCase().trim())
        .first();

      if (!active) return;

      if (found) {
        setCuenta(found);
        setCheckingSession(false);
      } else {
        localStorage.removeItem(SESSION_KEY);
        setCuenta(null);
        setCheckingSession(false);
        if (pathname !== '/cuenta') {
          router.replace('/cuenta');
        }
      }
    }

    void syncSession();
    return () => {
      active = false;
    };
  }, [pathname, open, router]);

  function cerrarSesion() {
    localStorage.removeItem(SESSION_KEY);
    setCuenta(null);
    setOpen(false);
    router.replace('/cuenta');
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 flex flex-col">
      {/* Barra superior fija */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-300">
        <div className="max-w-lg mx-auto px-4 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-label="Abrir menú"
              className="p-2 -ml-2 border border-slate-300 rounded-md bg-slate-50 text-slate-900 hover:bg-slate-200 shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <span className="font-bold text-base tracking-tight text-slate-900 block leading-none">
                Tickets Wi-Fi
              </span>
              <span className="text-[11px] text-slate-600 font-medium truncate block mt-0.5">
                {cuenta ? cuenta.email : 'Inicia sesión o regístrate'}
              </span>
            </div>
          </div>

          <Link
            href="/cuenta"
            className="flex items-center gap-1.5 border border-slate-300 bg-slate-50 px-2.5 py-1.5 rounded-md text-xs font-semibold text-slate-800 hover:bg-slate-200 shrink-0"
          >
            <UserCircle className="w-3.5 h-3.5 text-slate-700" />
            <span>{cuenta ? 'Mi Cuenta' : 'Acceder'}</span>
          </Link>
        </div>
      </header>

      {/* Fondo oscuro al abrir el menú */}
      {open && (
        <div
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-40 bg-slate-900/50"
        />
      )}

      {/* Cajón lateral (Drawer) */}
      <aside
        className={`fixed top-0 left-0 bottom-0 z-50 w-72 bg-white border-r border-slate-300 flex flex-col transition-transform duration-200 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="p-4 border-b border-slate-300 flex items-center justify-between bg-slate-900 text-white">
          <div className="min-w-0">
            <div className="font-bold text-base">Menú Principal</div>
            <div className="text-xs text-slate-300 truncate">
              {cuenta ? cuenta.email : 'Sin sesión activa'}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Cerrar menú"
            className="p-1.5 rounded-md border border-slate-700 text-slate-200 hover:bg-slate-800 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Estado de sesión en el menú */}
        <div className="p-3 m-3 border border-slate-300 rounded-md bg-slate-50">
          {cuenta ? (
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
                  Cuenta local
                </div>
                <div className="text-xs font-bold text-slate-900 truncate">
                  {cuenta.email}
                </div>
              </div>
              <button
                type="button"
                onClick={cerrarSesion}
                className="flex items-center gap-1 border border-slate-400 bg-white px-2 py-1 rounded-sm text-xs font-semibold text-slate-800 hover:bg-slate-100 shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                Salir
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-xs text-slate-700">
                Registra tu correo y contraseña o inicia sesión para usar la app.
              </p>
              <Link
                href="/cuenta"
                onClick={() => setOpen(false)}
                className="block text-center bg-slate-900 text-white text-xs font-semibold py-2 rounded-md"
              >
                Ir a Registro / Login
              </Link>
            </div>
          )}
        </div>

        {/* Enlaces de módulos */}
        <nav className="flex-1 px-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-semibold border transition-colors ${
                  active
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-800 border-transparent hover:bg-slate-100 hover:border-slate-300'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-300 text-[11px] text-slate-500">
          Modo 100% Local · Un solo dispositivo
        </div>
      </aside>

      {/* Contenido principal */}
      <div className="flex-1 w-full max-w-lg mx-auto bg-white border-x border-slate-300">
        {checkingSession && pathname !== '/cuenta' ? (
          <div className="p-6 text-sm text-slate-600">Verificando sesión local…</div>
        ) : (
          children
        )}
      </div>
    </div>
  );
}