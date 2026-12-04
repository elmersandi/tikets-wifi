'use client';

import { useEffect, useState } from 'react';
import { db, type Bloque, type Categoria, type Venta } from '@/lib/dexie';

function toLocalDateKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export default function HistorialPage() {
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [ventas, setVentas] = useState<Venta[]>([]);
  const [bloques, setBloques] = useState<Bloque[]>([]);
  const [filterDate, setFilterDate] = useState('');
  const [filterCat, setFilterCat] = useState('');

  useEffect(() => {
    let active = true;

    async function load() {
      await db.seedDefaultCategories();
      const [cs, vs, bs] = await Promise.all([
        db.categorias.toArray(),
        db.ventas.toArray(),
        db.bloques.toArray(),
      ]);

      if (!active) return;
      setCategorias([...cs].sort((a, b) => a.precio - b.precio));
      setVentas(
        [...vs].sort((a, b) => b.fechaVenta.localeCompare(a.fechaVenta))
      );
      setBloques(
        [...bs].sort((a, b) => b.fechaCreacion.localeCompare(a.fechaCreacion))
      );
    }

    void load();
    return () => {
      active = false;
    };
  }, []);

  const categoriaMap = new Map<string, Categoria>(
    categorias.map((c) => [c.uuid, c])
  );

  const filteredVentas = ventas.filter((v) => {
    const dateMatch = !filterDate || toLocalDateKey(v.fechaVenta) === filterDate;
    const catMatch = !filterCat || v.categoriaUuid === filterCat;
    return dateMatch && catMatch;
  });

  const filteredBloques = bloques.filter((b) => {
    const dateMatch =
      !filterDate || toLocalDateKey(b.fechaCreacion) === filterDate;
    const catMatch = !filterCat || b.categoriaUuid === filterCat;
    return dateMatch && catMatch;
  });

  const totalVentasFiltradas = filteredVentas.reduce(
    (acc, v) => acc + (v.precioUnitario || 0),
    0
  );

  return (
    <main className="p-4 pb-10 space-y-5 bg-white text-slate-900">
      <header className="border-b border-slate-300 pb-3">
        <h1 className="text-xl font-bold text-slate-900">Historial</h1>
        <p className="text-xs text-slate-600">
          Registro de bloques creados y tickets vendidos por día
        </p>
      </header>

      <div className="space-y-3 border border-slate-300 rounded-md p-3 bg-slate-50">
        <div>
          <label
            htmlFor="filtro-fecha"
            className="block text-xs font-semibold text-slate-700 mb-1"
          >
            Fecha
          </label>
          <input
            id="filtro-fecha"
            type="date"
            value={filterDate}
            onChange={(e) => setFilterDate(e.target.value)}
            className="w-full border border-slate-400 rounded-md px-3 py-2 bg-white text-slate-900 text-sm tabular-nums"
          />
        </div>

        <div>
          <label
            htmlFor="filtro-cat-historial"
            className="block text-xs font-semibold text-slate-700 mb-1"
          >
            Categoría
          </label>
          <select
            id="filtro-cat-historial"
            value={filterCat}
            onChange={(e) => setFilterCat(e.target.value)}
            className="w-full border border-slate-400 rounded-md px-3 py-2 bg-white text-slate-900 text-sm"
          >
            <option value="">Todas las categorías</option>
            {categorias.map((c) => (
              <option key={c.uuid} value={c.uuid}>
                {c.nombre} — S/ {c.precio.toFixed(2)}
              </option>
            ))}
          </select>
        </div>

        {(filterDate || filterCat) && (
          <div className="flex items-center justify-between pt-1 border-t border-slate-200 text-xs">
            <span className="text-slate-700 tabular-nums">
              Total ventas en filtro: <strong>S/ {totalVentasFiltradas.toFixed(2)}</strong>
            </span>
            <button
              type="button"
              onClick={() => {
                setFilterDate('');
                setFilterCat('');
              }}
              className="font-semibold text-slate-900 underline underline-offset-2"
            >
              Limpiar
            </button>
          </div>
        )}
      </div>

      <section>
        <h2 className="text-sm font-bold text-slate-800 mb-2">
          Bloques creados ({filteredBloques.length})
        </h2>
        {filteredBloques.length === 0 ? (
          <p className="text-slate-600 text-sm border border-slate-300 rounded-md p-3">
            Sin bloques para este filtro.
          </p>
        ) : (
          <ul className="space-y-2">
            {filteredBloques.map((b) => {
              const cat = categoriaMap.get(b.categoriaUuid);
              return (
                <li
                  key={b.uuid}
                  className="border border-slate-300 rounded-md p-3 bg-white"
                >
                  <div className="font-semibold text-sm text-slate-900 tabular-nums">
                    {cat ? `${cat.nombre} (S/ ${cat.precio.toFixed(2)})` : 'Bloque'} ·{' '}
                    {b.cantidadInicial} tickets
                  </div>
                  <div className="text-xs text-slate-600 mt-1 tabular-nums">
                    {new Date(b.fechaCreacion).toLocaleString('es-PE')} · Disp:{' '}
                    {b.cantidadDisponible}
                    {b.nota ? ` · ${b.nota}` : ''}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section>
        <h2 className="text-sm font-bold text-slate-800 mb-2">
          Ventas ({filteredVentas.length})
        </h2>
        {filteredVentas.length === 0 ? (
          <p className="text-slate-600 text-sm border border-slate-300 rounded-md p-3">
            Sin ventas para este filtro.
          </p>
        ) : (
          <ul className="space-y-2">
            {filteredVentas.map((v) => {
              const cat = categoriaMap.get(v.categoriaUuid);
              return (
                <li
                  key={v.uuid}
                  className="border border-slate-300 rounded-md p-3 bg-white"
                >
                  <div className="font-semibold text-sm text-slate-900 tabular-nums">
                    S/ {v.precioUnitario.toFixed(2)}
                    {cat ? ` · ${cat.nombre}` : ` · ${v.horas}h`}
                  </div>
                  <div className="text-xs text-slate-600 mt-1 tabular-nums">
                    {new Date(v.fechaVenta).toLocaleString('es-PE')}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}