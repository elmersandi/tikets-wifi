import Link from 'next/link';

const links = [
  { href: '/', label: 'Vender', icon: '🎟' },
  { href: '/bloques', label: 'Bloques', icon: '📦' },
  { href: '/reportes', label: 'Reportes', icon: '📊' },
  { href: '/historial', label: 'Historial', icon: '🕘' },
];

export function BottomNav() {
  return (
    <nav className="fixed bottom-0 left-0 right-0 border-t border-slate-300 bg-white">
      <div className="flex justify-around max-w-md mx-auto">
        {links.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            className="flex flex-col items-center py-2 px-4 text-sm text-slate-700 hover:text-slate-900"
          >
            <span className="text-xl">{l.icon}</span>
            <span>{l.label}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
}