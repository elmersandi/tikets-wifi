'use client';

import { useEffect, useMemo, useState } from 'react';
import { Calendar, Pencil, Trash2, Check, X, Filter } from 'lucide-react';
import { db, type Bloque, type Categoria } from '@/lib/dexie';

function toInputDate(isoOrDate: string): string {
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) {
    return new Date().toISOString().slice(0, 10);
  }
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function fromInputDateToIso(dateStr: string): string {
  const parts = dateStr.split('-').map((n) => Number.parseInt(n, 10));
  if (parts.length === 3 && parts.every((n) => !Number.isNaN(n))) {
    const d = new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
    return d.toISOString();
  }
  return new Date().toISOString();
}

function currentMonthValue(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export default function BloquesPage() {
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [bloques, setBloques] = useState<Bloque[]>([]);
  const [loading, setLoading] = useState(true);

  const [form, setForm] = useState({
    categoriaUuid: '',
    cantidad: '',
    fecha: toInputDate(new Date().toISOString()),
    nota: '',
  });
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Filtros de inventario
  const [filtroCategoria, setFiltroCategoria] = useState<string>('todas');
  const [filtroMes, setFiltroMes] = useState<string>('');
  const [filtroFecha, setFiltroFecha] = useState<string>('');

  // Edición de bloque
  const [editId, setEditId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState({
    cantidadInicial: '',
    cantidadDisponible: '',
    fecha: '',
    nota: '',
  });

  async function refreshData() {
    const [cats, bs] = await Promise.all([
      db.categorias.toArray(),
      db.bloques.toArray(),
    ]);
    setCategorias([...cats].sort((a, b) => a.precio - b.precio));
    setBloques(
      [...bs].sort((a, b) => b.fechaCreacion.localeCompare(a.fechaCreacion))
    );
  }

  useEffect(() => {
    let active = true;

    async function load() {
      await db.seedDefaultCategories();
      if (!active) return;
      await refreshData();
      if (active) setLoading(false);
    }

    void load();
    return () => {
      active = false;
    };
  }, []);

  function handleChange(
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFeedback(null);

    if (!form.categoriaUuid || !form.cantidad || !form.fecha) {
      setError('Selecciona una categoría, una cantidad y una fecha.');
      return;
    }

    const cantidad = Number.parseInt(form.cantidad, 10);
    if (Number.isNaN(cantidad) || cantidad <= 0) {
      setError('La cantidad debe ser un número mayor a 0.');
      return;
    }

    const now = new Date().toISOString();
    const fechaIso = fromInputDateToIso(form.fecha);

    const newBloque: Bloque = {
      uuid: crypto.randomUUID(),
      categoriaUuid: form.categoriaUuid,
      cantidadInicial: cantidad,
      cantidadDisponible: cantidad,
      fechaCreacion: fechaIso,
      nota: form.nota.trim(),
      updatedAt: now,
    };

    await db.bloques.add(newBloque);
    setForm((prev) => ({
      ...prev,
      cantidad: '',
      nota: '',
    }));
    setFeedback(`Bloque de ${cantidad} tickets creado.`);
    await refreshData();
  }

  function iniciarEdicion(b: Bloque) {
    if (typeof b.id !== 'number') return;
    setError(null);
    setFeedback(null);
    setEditId(b.id);
    setEditForm({
      cantidadInicial: String(b.cantidadInicial),
      cantidadDisponible: String(b.cantidadDisponible),
      fecha: toInputDate(b.fechaCreacion),
      nota: b.nota ?? '',
    });
  }

  function cancelarEdicion() {
    setEditId(null);
  }

  async function guardarEdicion(b: Bloque) {
    if (typeof b.id !== 'number') return;
    setError(null);
    setFeedback(null);

    const inicial = Number.parseInt(editForm.cantidadInicial, 10);
    const disponible = Number.parseInt(editForm.cantidadDisponible, 10);

    if (Number.isNaN(inicial) || inicial <= 0) {
      setError('La cantidad inicial debe ser mayor a 0.');
      return;
    }
    if (Number.isNaN(disponible) || disponible < 0) {
      setError('La cantidad disponible no puede ser negativa.');
      return;
    }
    if (disponible > inicial) {
      setError('La cantidad disponible no puede superar la cantidad inicial.');
      return;
    }

    const now = new Date().toISOString();
    await db.bloques.update(b.id, {
      cantidadInicial: inicial,
      cantidadDisponible: disponible,
      fechaCreacion: editForm.fecha
        ? fromInputDateToIso(editForm.fecha)
        : b.fechaCreacion,
      nota: editForm.nota.trim(),
      updatedAt: now,
    });

    setEditId(null);
    setFeedback('Bloque actualizado.');
    await refreshData();
  }

  async function eliminarBloque(b: Bloque) {
    if (typeof b.id !== 'number') return;
    const ok = window.confirm('¿Eliminar este bloque del inventario local?');
    if (!ok) return;

    await db.bloques.delete(b.id);
    if (editId === b.id) setEditId(null);
    setFeedback('Bloque eliminado.');
    await refreshData();
  }

  function limpiarFiltros() {
    setFiltroCategoria('todas');
    setFiltroMes('');
    setFiltroFecha('');
  }

  const bloquesFiltrados = useMemo(() => {
    return bloques.filter((b) => {
      if (filtroCategoria !== 'todas' && b.categoriaUuid !== filtroCategoria) {
        return false;
      }
      const fechaLocal = toInputDate(b.fechaCreacion);
      if (filtroFecha && fechaLocal !== filtroFecha) {
        return false;
      }
      if (filtroMes && !fechaLocal.startsWith(filtroMes)) {
        return false;
      }
      return true;
    });
  }, [bloques, filtroCategoria, filtroMes, filtroFecha]);

  const resumenFiltrado = useMemo(() => {
    const creados = bloquesFiltrados.reduce(
      (acc, b) => acc + (b.cantidadInicial || 0),
      0
    );
    const disponibles = bloquesFiltrados.reduce(
      (acc, b) => acc + (b.cantidadDisponible || 0),
      0
    );
    return { creados, disponibles };
  }, [bloquesFiltrados]);

  function formatDate(iso: string) {
    const d = new Date(iso);
    return d.toLocaleDateString('es-PE', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  }

  function progress(b: Bloque): number {
    if (b.cantidadInicial <= 0) return 0;
    const usado = b.cantidadInicial - b.cantidadDisponible;
    return Math.min(100, Math.max(0, (usado / b.cantidadInicial) * 100));
  }

  if (loading) {
    return (
      <div className="p-4 text-sm text-slate-700">
        Cargando bloques…
      </div>
    );
  }

  return (
    <main className="p-4 pb-10 space-y-5 bg-white text-slate-900">
      <header className="border-b border-slate-300 pb-3">
        <h1 className="text-xl font-bold text-slate-900">Bloques e Inventario</h1>
        <p className="text-xs text-slate-600">
          Crea lotes por fecha, edita o elimina bloques y filtra por día o mes
        </p>
      </header>

      {feedback && (
        <div className="border border-slate-800 bg-slate-900 text-white rounded-md px-3 py-2 text-xs font-medium">
          {feedback}
        </div>
      )}

      {error && (
        <div className="border border-red-400 bg-red-50 text-red-900 rounded-md px-3 py-2 text-xs font-medium">
          {error}
        </div>
      )}

      {/* Formulario para crear bloque con calendario */}
      <form
        onSubmit={handleSubmit}
        className="border border-slate-300 rounded-md p-4 space-y-3 bg-slate-50"
      >
        <h2 className="text-sm font-bold text-slate-900">Nuevo bloque de tickets</h2>

        <div>
          <label
            htmlFor="bloque-categoria"
            className="block text-xs font-semibold text-slate-800 mb-1"
          >
            Categoría / Tarifa
          </label>
          <select
            id="bloque-categoria"
            name="categoriaUuid"
            value={form.categoriaUuid}
            onChange={handleChange}
            className="w-full border border-slate-400 rounded-md px-3 py-2 bg-white text-slate-900 text-sm"
            required
          >
            <option value="">— Selecciona una tarifa —</option>
            {categorias.map((c) => (
              <option key={c.uuid} value={c.uuid}>
                {c.nombre} — S/ {c.precio.toFixed(2)}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label
              htmlFor="bloque-cantidad"
              className="block text-xs font-semibold text-slate-800 mb-1"
            >
              Cantidad de tickets
            </label>
            <input
              id="bloque-cantidad"
              type="number"
              name="cantidad"
              value={form.cantidad}
              onChange={handleChange}
              placeholder="Ej. 100"
              className="w-full border border-slate-400 rounded-md px-3 py-2 bg-white text-slate-900 text-sm tabular-nums"
              required
              min={1}
            />
          </div>

          <div>
            <label
              htmlFor="bloque-fecha"
              className="text-xs font-semibold text-slate-800 mb-1 flex items-center gap-1"
            >
              <Calendar className="w-3.5 h-3.5 text-slate-700" />
              Fecha de creación
            </label>
            <input
              id="bloque-fecha"
              type="date"
              name="fecha"
              value={form.fecha}
              onChange={handleChange}
              className="w-full border border-slate-400 rounded-md px-2.5 py-2 bg-white text-slate-900 text-sm tabular-nums"
              required
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="bloque-nota"
            className="block text-xs font-semibold text-slate-800 mb-1"
          >
            Nota (opcional)
          </label>
          <input
            id="bloque-nota"
            type="text"
            name="nota"
            value={form.nota}
            onChange={handleChange}
            placeholder="Ej. Lote turno mañana"
            className="w-full border border-slate-400 rounded-md px-3 py-2 bg-white text-slate-900 text-sm"
          />
        </div>

        <button
          type="submit"
          className="w-full bg-slate-900 text-white font-semibold py-2.5 px-4 rounded-md text-sm hover:bg-slate-800"
        >
          Crear bloque
        </button>
      </form>

      {/* Filtros por fecha, mes y categoría */}
      <section className="border border-slate-300 rounded-md p-3.5 bg-slate-50 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
            <Filter className="w-3.5 h-3.5" />
            <span>Filtrar inventario</span>
          </div>
          {(filtroCategoria !== 'todas' || filtroMes || filtroFecha) && (
            <button
              type="button"
              onClick={limpiarFiltros}
              className="text-xs font-semibold text-slate-700 underline underline-offset-2"
            >
              Limpiar filtros
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2">
          <div>
            <label
              htmlFor="filtro-cat"
              className="block text-[11px] font-semibold text-slate-700 mb-1"
            >
              Categoría
            </label>
            <select
              id="filtro-cat"
              value={filtroCategoria}
              onChange={(e) => setFiltroCategoria(e.target.value)}
              className="w-full border border-slate-300 rounded-md px-2.5 py-1.5 bg-white text-xs text-slate-900"
            >
              <option value="todas">Todas las categorías</option>
              {categorias.map((c) => (
                <option key={c.uuid} value={c.uuid}>
                  {c.nombre} — S/ {c.precio.toFixed(2)}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label
                htmlFor="filtro-fecha"
                className="block text-[11px] font-semibold text-slate-700 mb-1"
              >
                Por día exacto
              </label>
              <input
                id="filtro-fecha"
                type="date"
                value={filtroFecha}
                onChange={(e) => setFiltroFecha(e.target.value)}
                className="w-full border border-slate-300 rounded-md px-2 py-1.5 bg-white text-xs text-slate-900 tabular-nums"
              />
            </div>

            <div>
              <label
                htmlFor="filtro-mes"
                className="block text-[11px] font-semibold text-slate-700 mb-1"
              >
                Por mes
              </label>
              <input
                id="filtro-mes"
                type="month"
                value={filtroMes || currentMonthValue()}
                onChange={(e) => setFiltroMes(e.target.value)}
                className="w-full border border-slate-300 rounded-md px-2 py-1.5 bg-white text-xs text-slate-900 tabular-nums"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-200 text-xs">
          <div className="bg-white border border-slate-300 rounded-md p-2">
            <span className="text-slate-600 block text-[11px]">Tickets creados</span>
            <strong className="text-slate-900 text-sm tabular-nums">
              {resumenFiltrado.creados}
            </strong>
          </div>
          <div className="bg-white border border-slate-300 rounded-md p-2">
            <span className="text-slate-600 block text-[11px]">Disponibles ahora</span>
            <strong className="text-slate-900 text-sm tabular-nums">
              {resumenFiltrado.disponibles}
            </strong>
          </div>
        </div>
      </section>

      {/* Listado de bloques */}
      <section className="space-y-2.5">
        <h2 className="text-sm font-bold text-slate-800">
          Bloques ({bloquesFiltrados.length})
        </h2>

        {bloquesFiltrados.length === 0 ? (
          <p className="text-slate-600 text-sm border border-slate-300 rounded-md p-3">
            No hay bloques que coincidan con el filtro seleccionado.
          </p>
        ) : (
          <ul className="space-y-2.5">
            {bloquesFiltrados.map((b) => {
              const cat = categorias.find((c) => c.uuid === b.categoriaUuid);
              const pct = progress(b);
              const agotado = b.cantidadDisponible === 0;
              const isEditing = editId === b.id;

              return (
                <li
                  key={b.uuid}
                  className="border border-slate-300 rounded-md p-3 bg-white space-y-2"
                >
                  {isEditing ? (
                    <div className="space-y-2.5 bg-slate-50 p-2.5 rounded-md border border-slate-300">
                      <div className="text-xs font-bold text-slate-900">
                        Editando: {cat ? `${cat.nombre} (S/ ${cat.precio.toFixed(2)})` : 'Bloque'}
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                            Cantidad inicial
                          </label>
                          <input
                            type="number"
                            min={1}
                            value={editForm.cantidadInicial}
                            onChange={(e) =>
                              setEditForm((p) => ({
                                ...p,
                                cantidadInicial: e.target.value,
                              }))
                            }
                            className="w-full border border-slate-400 rounded-sm px-2 py-1.5 bg-white text-xs tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                            Disponible
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={editForm.cantidadDisponible}
                            onChange={(e) =>
                              setEditForm((p) => ({
                                ...p,
                                cantidadDisponible: e.target.value,
                              }))
                            }
                            className="w-full border border-slate-400 rounded-sm px-2 py-1.5 bg-white text-xs tabular-nums"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                            Fecha
                          </label>
                          <input
                            type="date"
                            value={editForm.fecha}
                            onChange={(e) =>
                              setEditForm((p) => ({ ...p, fecha: e.target.value }))
                            }
                            className="w-full border border-slate-400 rounded-sm px-2 py-1.5 bg-white text-xs tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                            Nota
                          </label>
                          <input
                            type="text"
                            value={editForm.nota}
                            onChange={(e) =>
                              setEditForm((p) => ({ ...p, nota: e.target.value }))
                            }
                            className="w-full border border-slate-400 rounded-sm px-2 py-1.5 bg-white text-xs"
                          />
                        </div>
                      </div>

                      <div className="flex justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={cancelarEdicion}
                          className="flex items-center gap-1 border border-slate-400 bg-white text-slate-800 px-2.5 py-1 rounded-sm text-xs font-semibold"
                        >
                          <X className="w-3.5 h-3.5" />
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() => void guardarEdicion(b)}
                          className="flex items-center gap-1 bg-slate-900 text-white px-2.5 py-1 rounded-sm text-xs font-semibold"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Guardar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex justify-between items-start gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-sm text-slate-900 tabular-nums">
                            {cat
                              ? `${cat.nombre} (S/ ${cat.precio.toFixed(2)})`
                              : 'Categoría no encontrada'}
                          </div>
                          <div className="text-xs text-slate-600 mt-0.5 tabular-nums">
                            {b.cantidadDisponible} / {b.cantidadInicial} disponibles ·{' '}
                            {formatDate(b.fechaCreacion)}
                            {b.nota ? ` · ${b.nota}` : ''}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={`text-xs font-semibold px-2 py-0.5 rounded-sm border ${
                              agotado
                                ? 'bg-slate-200 text-slate-800 border-slate-400'
                                : 'bg-slate-100 text-slate-900 border-slate-400'
                            }`}
                          >
                            {agotado ? 'Agotado' : 'Activo'}
                          </span>
                          <button
                            type="button"
                            onClick={() => iniciarEdicion(b)}
                            aria-label="Editar bloque"
                            className="p-1.5 border border-slate-300 rounded-sm bg-slate-50 text-slate-800 hover:bg-slate-200"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void eliminarBloque(b)}
                            aria-label="Eliminar bloque"
                            className="p-1.5 border border-slate-300 rounded-sm bg-slate-50 text-slate-800 hover:bg-red-100 hover:text-red-900"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="h-2 bg-slate-200 border border-slate-300 rounded-sm overflow-hidden">
                        <div
                          className="h-full bg-slate-800 transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </>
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