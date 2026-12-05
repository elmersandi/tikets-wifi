'use client';

import { useCallback, useEffect, useState } from 'react';
import { Pencil, Trash2, Check, X } from 'lucide-react';
import {
  db,
  type Bloque,
  type Categoria,
  type MetodoPago,
  type Venta,
} from '@/lib/dexie';

function toLocalDateKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function labelMetodo(m?: MetodoPago): string {
  if (m === 'yape') return 'Yape';
  if (m === 'cortesia') return 'Uso propio (S/ 0)';
  return 'Efectivo';
}

export default function HistorialPage() {
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [ventas, setVentas] = useState<Venta[]>([]);
  const [bloques, setBloques] = useState<Bloque[]>([]);
  const [filterDate, setFilterDate] = useState('');
  const [filterCat, setFilterCat] = useState('');
  const [filterMetodo, setFilterMetodo] = useState('');

  const [editingUuid, setEditingUuid] = useState<string | null>(null);
  const [editCliente, setEditCliente] = useState('');
  const [editMetodo, setEditMetodo] = useState<MetodoPago>('efectivo');
  const [editPrecio, setEditPrecio] = useState('0');
  const [feedback, setFeedback] = useState('');

  const load = useCallback(async () => {
    await db.seedDefaultCategories();
    const [cs, vs, bs] = await Promise.all([
      db.categorias.toArray(),
      db.ventas.toArray(),
      db.bloques.toArray(),
    ]);

    setCategorias([...cs].sort((a, b) => a.precio - b.precio));
    setVentas(
      [...vs].sort((a, b) => b.fechaVenta.localeCompare(a.fechaVenta))
    );
    setBloques(
      [...bs].sort((a, b) => b.fechaCreacion.localeCompare(a.fechaCreacion))
    );
  }, []);

  useEffect(() => {
    let active = true;

    async function init() {
      if (active) {
        await load();
      }
    }

    void init();
    return () => {
      active = false;
    };
  }, [load]);

  const categoriaMap = new Map<string, Categoria>(
    categorias.map((c) => [c.uuid, c])
  );

  const filteredVentas = ventas.filter((v) => {
    const dateMatch = !filterDate || toLocalDateKey(v.fechaVenta) === filterDate;
    const catMatch = !filterCat || v.categoriaUuid === filterCat;
    const metodoActual = v.metodoPago || 'efectivo';
    const metodoMatch = !filterMetodo || metodoActual === filterMetodo;
    return dateMatch && catMatch && metodoMatch;
  });

  const filteredBloques = bloques.filter((b) => {
    const dateMatch =
      !filterDate || toLocalDateKey(b.fechaCreacion) === filterDate;
    const catMatch = !filterCat || b.categoriaUuid === filterCat;
    return dateMatch && catMatch;
  });

  const totalEfectivo = filteredVentas
    .filter((v) => (v.metodoPago || 'efectivo') === 'efectivo')
    .reduce((acc, v) => acc + (v.precioUnitario || 0), 0);

  const totalYape = filteredVentas
    .filter((v) => v.metodoPago === 'yape')
    .reduce((acc, v) => acc + (v.precioUnitario || 0), 0);

  const countPropios = filteredVentas.filter(
    (v) => v.metodoPago === 'cortesia' || v.precioUnitario === 0
  ).length;

  const totalVentasFiltradas = totalEfectivo + totalYape;

  function startEdit(v: Venta) {
    setEditingUuid(v.uuid);
    setEditCliente(v.cliente ?? '');
    setEditMetodo(v.metodoPago || 'efectivo');
    setEditPrecio(String(v.precioUnitario));
    setFeedback('');
  }

  function handleEditMetodoChange(nuevoMetodo: MetodoPago, categoriaUuid: string) {
    setEditMetodo(nuevoMetodo);
    if (nuevoMetodo === 'cortesia') {
      setEditPrecio('0');
    } else if (Number(editPrecio) === 0) {
      const cat = categoriaMap.get(categoriaUuid);
      if (cat) setEditPrecio(String(cat.precio));
    }
  }

  async function saveEdit(v: Venta) {
    if (typeof v.id !== 'number') return;
    const precioFinal =
      editMetodo === 'cortesia' ? 0 : Math.max(0, Number(editPrecio) || 0);

    await db.ventas.update(v.id, {
      cliente: editCliente.trim() || undefined,
      metodoPago: editMetodo,
      precioUnitario: precioFinal,
      updatedAt: new Date().toISOString(),
    });

    setEditingUuid(null);
    setFeedback('Registro actualizado.');
    await load();
  }

  async function handleDeleteVenta(v: Venta) {
    const ok = window.confirm(
      `¿Eliminar este registro (S/ ${v.precioUnitario.toFixed(2)}) y devolver 1 ticket al bloque?`
    );
    if (!ok) return;

    const now = new Date().toISOString();
    await db.transaction('rw', [db.ventas, db.bloques], async () => {
      if (typeof v.id === 'number') {
        await db.ventas.delete(v.id);
      } else {
        await db.ventas.where('uuid').equals(v.uuid).delete();
      }

      const bloque = await db.bloques
        .where('uuid')
        .equals(v.bloqueUuid)
        .first();

      if (bloque && typeof bloque.id === 'number') {
        await db.bloques.update(bloque.id, {
          cantidadDisponible: Math.min(
            bloque.cantidadInicial,
            (bloque.cantidadDisponible || 0) + 1
          ),
          updatedAt: now,
        });
      }
    });

    if (editingUuid === v.uuid) setEditingUuid(null);
    setFeedback('Registro eliminado y ticket devuelto al stock.');
    await load();
  }

  return (
    <main className="p-4 pb-12 space-y-5 bg-white text-slate-900">
      <header className="border-b border-slate-300 pb-3">
        <h1 className="text-xl font-bold text-slate-900">Historial</h1>
        <p className="text-xs text-slate-600">
          Registro de bloques, ventas, cliente, método de pago y edición
        </p>
      </header>

      {feedback && (
        <div className="border border-slate-400 bg-slate-100 text-slate-900 text-xs font-semibold px-3 py-2 rounded-md">
          {feedback}
        </div>
      )}

      {/* Saldos del filtro actual */}
      <section className="grid grid-cols-3 gap-2">
        <div className="border border-slate-300 rounded-md p-2.5 bg-slate-50">
          <div className="text-[11px] font-semibold text-slate-600">Efectivo</div>
          <div className="tabular-nums text-sm font-bold text-slate-900 mt-0.5">
            S/ {totalEfectivo.toFixed(2)}
          </div>
        </div>
        <div className="border border-slate-300 rounded-md p-2.5 bg-slate-50">
          <div className="text-[11px] font-semibold text-slate-600">Yape</div>
          <div className="tabular-nums text-sm font-bold text-slate-900 mt-0.5">
            S/ {totalYape.toFixed(2)}
          </div>
        </div>
        <div className="border border-slate-300 rounded-md p-2.5 bg-slate-50">
          <div className="text-[11px] font-semibold text-slate-600">Míos (S/ 0)</div>
          <div className="tabular-nums text-sm font-bold text-slate-900 mt-0.5">
            {countPropios} tk
          </div>
        </div>
      </section>

      <div className="space-y-3 border border-slate-300 rounded-md p-3 bg-slate-50">
        <div className="grid grid-cols-2 gap-2">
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
              htmlFor="filtro-metodo"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Pago / Tipo
            </label>
            <select
              id="filtro-metodo"
              value={filterMetodo}
              onChange={(e) => setFilterMetodo(e.target.value)}
              className="w-full border border-slate-400 rounded-md px-2.5 py-2 bg-white text-slate-900 text-sm"
            >
              <option value="">Todos</option>
              <option value="efectivo">Efectivo</option>
              <option value="yape">Yape</option>
              <option value="cortesia">Uso propio (S/ 0)</option>
            </select>
          </div>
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

        {(filterDate || filterCat || filterMetodo) && (
          <div className="flex items-center justify-between pt-1 border-t border-slate-200 text-xs">
            <span className="text-slate-700 tabular-nums">
              Total ventas en filtro:{' '}
              <strong>S/ {totalVentasFiltradas.toFixed(2)}</strong>
            </span>
            <button
              type="button"
              onClick={() => {
                setFilterDate('');
                setFilterCat('');
                setFilterMetodo('');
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
              const isEditing = editingUuid === v.uuid;
              const metodo = v.metodoPago || 'efectivo';

              return (
                <li
                  key={v.uuid}
                  className="border border-slate-300 rounded-md p-3 bg-white space-y-2"
                >
                  {isEditing ? (
                    <div className="space-y-2.5 bg-slate-50 p-2.5 rounded-md border border-slate-300">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Nombre del cliente
                        </label>
                        <input
                          type="text"
                          value={editCliente}
                          onChange={(e) => setEditCliente(e.target.value)}
                          placeholder="Opcional (ej. Carlos, Uso propio)"
                          className="w-full border border-slate-400 rounded-md px-2.5 py-1.5 bg-white text-slate-900 text-xs"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                            Método / Tipo
                          </label>
                          <select
                            value={editMetodo}
                            onChange={(e) =>
                              handleEditMetodoChange(
                                e.target.value as MetodoPago,
                                v.categoriaUuid
                              )
                            }
                            className="w-full border border-slate-400 rounded-md px-2 py-1.5 bg-white text-slate-900 text-xs"
                          >
                            <option value="efectivo">Efectivo</option>
                            <option value="yape">Yape</option>
                            <option value="cortesia">Uso propio (S/ 0)</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                            Monto (S/)
                          </label>
                          <input
                            type="number"
                            step="0.10"
                            min="0"
                            disabled={editMetodo === 'cortesia'}
                            value={editPrecio}
                            onChange={(e) => setEditPrecio(e.target.value)}
                            className="w-full border border-slate-400 rounded-md px-2.5 py-1.5 bg-white text-slate-900 text-xs tabular-nums disabled:bg-slate-200"
                          />
                        </div>
                      </div>

                      <div className="flex justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setEditingUuid(null)}
                          className="flex items-center gap-1 border border-slate-400 bg-white text-slate-800 px-2.5 py-1 rounded-md text-xs font-semibold"
                        >
                          <X className="w-3.5 h-3.5" />
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() => void saveEdit(v)}
                          className="flex items-center gap-1 bg-slate-900 text-white px-2.5 py-1 rounded-md text-xs font-semibold"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Guardar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-sm text-slate-900 tabular-nums">
                            S/ {v.precioUnitario.toFixed(2)}
                            {cat ? ` · ${cat.nombre}` : ` · ${v.horas}h`}
                          </span>
                          <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded-xs border border-slate-300 bg-slate-50 text-slate-800">
                            {labelMetodo(metodo)}
                          </span>
                        </div>
                        {v.cliente && (
                          <div className="text-xs text-slate-800 mt-0.5">
                            Cliente: <strong>{v.cliente}</strong>
                          </div>
                        )}
                        <div className="text-xs text-slate-600 mt-1 tabular-nums">
                          {new Date(v.fechaVenta).toLocaleString('es-PE')}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEdit(v)}
                          title="Editar registro"
                          className="p-1.5 border border-slate-300 rounded-md text-slate-700 hover:bg-slate-100"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteVenta(v)}
                          title="Eliminar registro"
                          className="p-1.5 border border-red-300 rounded-md text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}