'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Plus,
  Minus,
  Trash2,
  ShoppingBag,
  CheckCircle2,
  Pencil,
  Check,
  X,
} from 'lucide-react';
import {
  db,
  type Bloque,
  type Categoria,
  type MetodoPago,
  type Venta,
} from '@/lib/dexie';

function stockFor(categoriaUuid: string, bloques: Bloque[]): number {
  return bloques
    .filter((b) => b.categoriaUuid === categoriaUuid)
    .reduce((acc, b) => acc + (b.cantidadDisponible || 0), 0);
}

function toLocalDateKey(isoOrDate: Date | string): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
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

export default function Home() {
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [bloques, setBloques] = useState<Bloque[]>([]);
  const [ventas, setVentas] = useState<Venta[]>([]);
  const [ultimaVenta, setUltimaVenta] = useState<Venta | null>(null);

  // Filtros en ventas
  const [filterCategoria, setFilterCategoria] = useState<string>('all');
  const [filterFecha, setFilterFecha] = useState<string>(() =>
    toLocalDateKey(new Date())
  );

  // Datos de cobro en carrito
  const [clienteNombre, setClienteNombre] = useState<string>('');
  const [metodoPago, setMetodoPago] = useState<MetodoPago>('efectivo');

  const [todayProfit, setTodayProfit] = useState<number>(0);
  const [todayTicketsCount, setTodayTicketsCount] = useState<number>(0);
  const [carrito, setCarrito] = useState<Record<string, number>>({});
  const [confirmando, setConfirmando] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Edición rápida de registro en la lista inferior
  const [editingUuid, setEditingUuid] = useState<string | null>(null);
  const [editCliente, setEditCliente] = useState<string>('');
  const [editMetodo, setEditMetodo] = useState<MetodoPago>('efectivo');
  const [editPrecio, setEditPrecio] = useState<string>('0');

  const loadData = useCallback(async () => {
    const [cats, bs, vs] = await Promise.all([
      db.categorias.toArray(),
      db.bloques.toArray(),
      db.ventas.toArray(),
    ]);

    const orderedCats = [...cats].sort((a, b) => a.precio - b.precio);
    setCategorias(orderedCats);
    setBloques(bs);
    setVentas([...vs].sort((a, b) => b.fechaVenta.localeCompare(a.fechaVenta)));

    const now = new Date();
    const startOfDay = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    ).toISOString();

    const todayVentas = vs.filter((v) => v.fechaVenta >= startOfDay);
    const profit = todayVentas.reduce((acc, v) => acc + v.precioUnitario, 0);
    setTodayProfit(profit);
    setTodayTicketsCount(todayVentas.length);

    const sortedVentas = [...vs].sort((a, b) =>
      b.fechaVenta.localeCompare(a.fechaVenta)
    );
    setUltimaVenta(sortedVentas[0] ?? null);
  }, []);

  useEffect(() => {
    let active = true;

    async function init() {
      await db.seedDefaultCategories();
      if (active) {
        await loadData();
      }
    }

    void init();
    return () => {
      active = false;
    };
  }, [loadData]);

  const categoriaMap = useMemo(
    () => new Map<string, Categoria>(categorias.map((c) => [c.uuid, c])),
    [categorias]
  );

  const totalStockGeneral = useMemo(
    () => bloques.reduce((acc, b) => acc + (b.cantidadDisponible || 0), 0),
    [bloques]
  );

  const categoriasVisibles = useMemo(() => {
    if (filterCategoria === 'all') return categorias;
    return categorias.filter((c) => c.uuid === filterCategoria);
  }, [categorias, filterCategoria]);

  const itemsCarrito = useMemo(() => {
    return categorias
      .map((cat) => {
        const cantidad = carrito[cat.uuid] || 0;
        const disponible = stockFor(cat.uuid, bloques);
        const precioCobro = metodoPago === 'cortesia' ? 0 : cat.precio;
        return {
          categoria: cat,
          cantidad,
          disponible,
          precioCobro,
          subtotal: cantidad * precioCobro,
        };
      })
      .filter((item) => item.cantidad > 0);
  }, [categorias, carrito, bloques, metodoPago]);

  const totalCarrito = useMemo(
    () => itemsCarrito.reduce((acc, item) => acc + item.subtotal, 0),
    [itemsCarrito]
  );

  const totalTicketsCarrito = useMemo(
    () => itemsCarrito.reduce((acc, item) => acc + item.cantidad, 0),
    [itemsCarrito]
  );

  const ventasFiltradas = useMemo(() => {
    return ventas.filter((v) => {
      const matchCat =
        filterCategoria === 'all' || v.categoriaUuid === filterCategoria;
      const matchFecha =
        !filterFecha || toLocalDateKey(v.fechaVenta) === filterFecha;
      return matchCat && matchFecha;
    });
  }, [ventas, filterCategoria, filterFecha]);

  const resumenFiltrado = useMemo(() => {
    const efectivo = ventasFiltradas
      .filter((v) => (v.metodoPago || 'efectivo') === 'efectivo')
      .reduce((acc, v) => acc + (v.precioUnitario || 0), 0);
    const yape = ventasFiltradas
      .filter((v) => v.metodoPago === 'yape')
      .reduce((acc, v) => acc + (v.precioUnitario || 0), 0);
    const propios = ventasFiltradas.filter(
      (v) => v.metodoPago === 'cortesia' || v.precioUnitario === 0
    ).length;

    return { efectivo, yape, propios };
  }, [ventasFiltradas]);

  function agregarAlCarrito(categoriaUuid: string) {
    setErrorMsg(null);
    setFeedback(null);
    const disponible = stockFor(categoriaUuid, bloques);
    const actual = carrito[categoriaUuid] || 0;

    if (actual + 1 > disponible) {
      setErrorMsg('No hay más stock disponible de esa categoría.');
      return;
    }

    setCarrito((prev) => ({
      ...prev,
      [categoriaUuid]: (prev[categoriaUuid] || 0) + 1,
    }));
  }

  function quitarDelCarrito(categoriaUuid: string) {
    setErrorMsg(null);
    setCarrito((prev) => {
      const actual = prev[categoriaUuid] || 0;
      if (actual <= 1) {
        const next = { ...prev };
        delete next[categoriaUuid];
        return next;
      }
      return {
        ...prev,
        [categoriaUuid]: actual - 1,
      };
    });
  }

  function limpiarCarrito() {
    setCarrito({});
    setClienteNombre('');
    setMetodoPago('efectivo');
    setErrorMsg(null);
  }

  async function confirmarVentaCarrito() {
    if (itemsCarrito.length === 0) return;
    setConfirmando(true);
    setErrorMsg(null);
    setFeedback(null);

    try {
      const now = new Date().toISOString();
      const clienteClean = clienteNombre.trim() || undefined;

      await db.transaction('rw', [db.bloques, db.ventas], async () => {
        for (const item of itemsCarrito) {
          let restantePorDescontar = item.cantidad;

          const candidateBlocks = await db.bloques
            .where('categoriaUuid')
            .equals(item.categoria.uuid)
            .and((b) => (b.cantidadDisponible || 0) > 0)
            .sortBy('fechaCreacion');

          const totalDisponible = candidateBlocks.reduce(
            (sum, b) => sum + (b.cantidadDisponible || 0),
            0
          );

          if (totalDisponible < restantePorDescontar) {
            throw new Error(
              `Stock insuficiente para ${item.categoria.nombre} (S/ ${item.categoria.precio.toFixed(2)}).`
            );
          }

          for (const block of candidateBlocks) {
            if (restantePorDescontar <= 0) break;
            const disp = block.cantidadDisponible || 0;
            const descontarAqui = Math.min(disp, restantePorDescontar);

            if (typeof block.id === 'number') {
              await db.bloques.update(block.id, {
                cantidadDisponible: disp - descontarAqui,
                updatedAt: now,
              });
            }

            for (let i = 0; i < descontarAqui; i++) {
              await db.ventas.add({
                uuid: crypto.randomUUID(),
                bloqueUuid: block.uuid,
                categoriaUuid: item.categoria.uuid,
                precioUnitario: item.precioCobro,
                horas: item.categoria.horas,
                fechaVenta: now,
                cliente: clienteClean,
                metodoPago,
                updatedAt: now,
              });
            }

            restantePorDescontar -= descontarAqui;
          }
        }
      });

      const resumen = itemsCarrito
        .map((i) => `${i.cantidad}× S/ ${i.precioCobro.toFixed(2)}`)
        .join(' + ');

      setCarrito({});
      setClienteNombre('');
      setMetodoPago('efectivo');
      setFeedback(
        `Registrado (${labelMetodo(metodoPago)}): ${resumen} = S/ ${totalCarrito.toFixed(2)}`
      );
      await loadData();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo completar la venta.'
      );
    } finally {
      setConfirmando(false);
    }
  }

  async function undoLastSale() {
    if (!ultimaVenta || typeof ultimaVenta.id !== 'number') return;
    setErrorMsg(null);
    setFeedback(null);

    const now = new Date().toISOString();
    const targetVenta = ultimaVenta;

    await db.transaction('rw', [db.bloques, db.ventas], async () => {
      await db.ventas.delete(targetVenta.id!);
      const block = await db.bloques
        .where('uuid')
        .equals(targetVenta.bloqueUuid)
        .first();

      if (block && typeof block.id === 'number') {
        await db.bloques.update(block.id, {
          cantidadDisponible: Math.min(
            block.cantidadInicial,
            (block.cantidadDisponible || 0) + 1
          ),
          updatedAt: now,
        });
      }
    });

    setFeedback(
      `Último registro anulado (S/ ${targetVenta.precioUnitario.toFixed(2)}). Stock devuelto.`
    );
    await loadData();
  }

  function startEditRegistro(v: Venta) {
    setEditingUuid(v.uuid);
    setEditCliente(v.cliente ?? '');
    setEditMetodo(v.metodoPago || 'efectivo');
    setEditPrecio(String(v.precioUnitario));
  }

  function onChangeEditMetodo(nuevoMetodo: MetodoPago, categoriaUuid: string) {
    setEditMetodo(nuevoMetodo);
    if (nuevoMetodo === 'cortesia') {
      setEditPrecio('0');
    } else if (Number(editPrecio) === 0) {
      const cat = categoriaMap.get(categoriaUuid);
      if (cat) setEditPrecio(String(cat.precio));
    }
  }

  async function saveEditRegistro(v: Venta) {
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
    await loadData();
  }

  async function deleteRegistro(v: Venta) {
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

      const block = await db.bloques
        .where('uuid')
        .equals(v.bloqueUuid)
        .first();

      if (block && typeof block.id === 'number') {
        await db.bloques.update(block.id, {
          cantidadDisponible: Math.min(
            block.cantidadInicial,
            (block.cantidadDisponible || 0) + 1
          ),
          updatedAt: now,
        });
      }
    });

    if (editingUuid === v.uuid) setEditingUuid(null);
    setFeedback('Registro eliminado y ticket devuelto al stock.');
    await loadData();
  }

  return (
    <main className="p-4 pb-12 space-y-4 bg-white text-slate-900">
      {/* Encabezado y métricas rápidas del día */}
      <header className="border-b border-slate-300 pb-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Vender Tickets</h1>
            <p className="text-xs text-slate-600">
              Filtra, arma el pedido, registra cliente/pago y controla stock
            </p>
          </div>
          <Link
            href="/bloques"
            className="border border-slate-400 bg-slate-100 text-slate-900 px-3 py-1.5 rounded-md text-xs font-semibold hover:bg-slate-200 shrink-0"
          >
            + Bloques
          </Link>
        </div>

        <div className="grid grid-cols-3 gap-2 pt-1">
          <div className="border border-slate-300 rounded-md p-2.5 bg-slate-50">
            <div className="text-[11px] font-semibold text-slate-600">Caja hoy</div>
            <div className="text-sm font-bold text-slate-900 tabular-nums mt-0.5">
              S/ {todayProfit.toFixed(2)}
            </div>
          </div>
          <div className="border border-slate-300 rounded-md p-2.5 bg-slate-50">
            <div className="text-[11px] font-semibold text-slate-600">Vendidos hoy</div>
            <div className="text-sm font-bold text-slate-900 tabular-nums mt-0.5">
              {todayTicketsCount}
            </div>
          </div>
          <div className="border border-slate-300 rounded-md p-2.5 bg-slate-50">
            <div className="text-[11px] font-semibold text-slate-600">Stock total</div>
            <div className="text-sm font-bold text-slate-900 tabular-nums mt-0.5">
              {totalStockGeneral}
            </div>
          </div>
        </div>
      </header>

      {/* Filtros por categoría y fecha */}
      <section className="grid grid-cols-2 gap-2 border border-slate-300 rounded-md p-3 bg-slate-50">
        <div>
          <label
            htmlFor="venta-filtro-cat"
            className="block text-[11px] font-semibold text-slate-700 mb-1"
          >
            Categoría
          </label>
          <select
            id="venta-filtro-cat"
            value={filterCategoria}
            onChange={(e) => setFilterCategoria(e.target.value)}
            className="w-full border border-slate-400 rounded-md px-2.5 py-1.5 bg-white text-slate-900 text-xs"
          >
            <option value="all">Todas las tarifas</option>
            {categorias.map((c) => (
              <option key={c.uuid} value={c.uuid}>
                {c.nombre} (S/ {c.precio.toFixed(2)})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="venta-filtro-fecha"
            className="block text-[11px] font-semibold text-slate-700 mb-1"
          >
            Fecha de registros
          </label>
          <input
            id="venta-filtro-fecha"
            type="date"
            value={filterFecha}
            onChange={(e) => setFilterFecha(e.target.value)}
            className="w-full border border-slate-400 rounded-md px-2.5 py-1.5 bg-white text-slate-900 text-xs tabular-nums"
          />
        </div>
      </section>

      {feedback && (
        <div className="flex items-start gap-2 border border-slate-800 bg-slate-900 text-white rounded-md px-3 py-2.5 text-xs font-medium">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{feedback}</span>
        </div>
      )}

      {errorMsg && (
        <div className="border border-red-400 bg-red-50 text-red-900 rounded-md px-3 py-2.5 text-xs font-medium">
          {errorMsg}
        </div>
      )}

      {/* Carrito de venta con cliente y método de pago */}
      <section className="border border-slate-300 rounded-md p-3.5 bg-slate-50 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-slate-900" />
            <h2 className="text-sm font-bold text-slate-900">
              Venta en curso ({totalTicketsCarrito}{' '}
              {totalTicketsCarrito === 1 ? 'ticket' : 'tickets'})
            </h2>
          </div>

          {itemsCarrito.length > 0 && (
            <button
              type="button"
              onClick={limpiarCarrito}
              className="flex items-center gap-1 text-xs font-semibold text-slate-700 hover:text-slate-900"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Limpiar
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2">
          <div>
            <label
              htmlFor="cliente-nombre"
              className="block text-[11px] font-semibold text-slate-700 mb-1"
            >
              Nombre del cliente (opcional)
            </label>
            <input
              id="cliente-nombre"
              type="text"
              value={clienteNombre}
              onChange={(e) => setClienteNombre(e.target.value)}
              placeholder="Ej. Luis, vecino, o 'Uso propio'"
              className="w-full border border-slate-400 rounded-md px-3 py-1.5 bg-white text-slate-900 text-xs"
            />
          </div>

          <div>
            <span className="block text-[11px] font-semibold text-slate-700 mb-1">
              Pago / Tipo de ticket
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => setMetodoPago('efectivo')}
                className={`py-1.5 px-2 rounded-md text-xs font-semibold border ${
                  metodoPago === 'efectivo'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-800 border-slate-300'
                }`}
              >
                Efectivo
              </button>
              <button
                type="button"
                onClick={() => setMetodoPago('yape')}
                className={`py-1.5 px-2 rounded-md text-xs font-semibold border ${
                  metodoPago === 'yape'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-800 border-slate-300'
                }`}
              >
                Yape
              </button>
              <button
                type="button"
                onClick={() => setMetodoPago('cortesia')}
                className={`py-1.5 px-2 rounded-md text-xs font-semibold border ${
                  metodoPago === 'cortesia'
                    ? 'bg-amber-900 text-white border-amber-900'
                    : 'bg-white text-slate-800 border-slate-300'
                }`}
              >
                Mío (S/ 0)
              </button>
            </div>
          </div>
        </div>

        {itemsCarrito.length === 0 ? (
          <p className="text-xs text-slate-600">
            Toca <strong>+ Agregar</strong> en las tarifas de abajo para armar el pedido.
          </p>
        ) : (
          <div className="space-y-2">
            <ul className="divide-y divide-slate-200 border border-slate-300 rounded-md bg-white">
              {itemsCarrito.map(
                ({ categoria, cantidad, precioCobro, subtotal }) => (
                  <li
                    key={categoria.uuid}
                    className="p-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900">
                        S/ {precioCobro.toFixed(2)} — {categoria.nombre}
                      </div>
                      <div className="text-slate-600 tabular-nums">
                        {cantidad} × S/ {precioCobro.toFixed(2)} ={' '}
                        <strong className="text-slate-900">
                          S/ {subtotal.toFixed(2)}
                        </strong>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => quitarDelCarrito(categoria.uuid)}
                        aria-label={`Quitar uno de ${categoria.nombre}`}
                        className="p-1.5 border border-slate-300 rounded-sm bg-slate-100 text-slate-900 hover:bg-slate-200"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-6 text-center font-bold tabular-nums">
                        {cantidad}
                      </span>
                      <button
                        type="button"
                        onClick={() => agregarAlCarrito(categoria.uuid)}
                        aria-label={`Agregar uno más de ${categoria.nombre}`}
                        className="p-1.5 border border-slate-300 rounded-sm bg-slate-100 text-slate-900 hover:bg-slate-200"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                )
              )}
            </ul>

            <div className="flex items-center justify-between border-t border-slate-300 pt-2.5">
              <span className="text-sm font-bold text-slate-900">
                Total ({labelMetodo(metodoPago)}):
              </span>
              <span className="text-lg font-bold text-slate-900 tabular-nums">
                S/ {totalCarrito.toFixed(2)}
              </span>
            </div>

            <button
              type="button"
              onClick={confirmarVentaCarrito}
              disabled={confirmando}
              className="w-full bg-slate-900 text-white py-2.5 rounded-md text-sm font-bold hover:bg-slate-800 disabled:opacity-50"
            >
              {confirmando
                ? 'Descontando stock…'
                : `Confirmar Registro — S/ ${totalCarrito.toFixed(2)}`}
            </button>
          </div>
        )}
      </section>

      {/* Deshacer último registro */}
      {ultimaVenta && (
        <div className="flex items-center justify-between border border-slate-300 rounded-md px-3 py-2 bg-white text-xs">
          <span className="text-slate-700 tabular-nums">
            Último: <strong>S/ {ultimaVenta.precioUnitario.toFixed(2)}</strong> (
            {labelMetodo(ultimaVenta.metodoPago)})
          </span>
          <button
            type="button"
            onClick={undoLastSale}
            className="border border-slate-400 bg-slate-100 text-slate-900 px-2.5 py-1 rounded-sm font-semibold hover:bg-slate-200"
          >
            Deshacer
          </button>
        </div>
      )}

      {/* Tarifas y stock filtrados */}
      <section className="space-y-2.5">
        <h2 className="text-xs font-bold uppercase tracking-wide text-slate-700">
          Stock disponible ({categoriasVisibles.length})
        </h2>

        {categoriasVisibles.map((cat) => {
          const stock = stockFor(cat.uuid, bloques);
          const enCarrito = carrito[cat.uuid] || 0;
          const restanteTrasCarrito = Math.max(0, stock - enCarrito);

          return (
            <div
              key={cat.uuid}
              className={`border border-slate-300 rounded-md p-3 bg-white flex items-center justify-between gap-3 ${
                stock === 0 ? 'opacity-70 bg-slate-50' : ''
              }`}
            >
              <div className="min-w-0">
                <div className="font-bold text-sm text-slate-900">
                  S/ {cat.precio.toFixed(2)} — {cat.nombre}
                </div>
                <div className="text-xs text-slate-600 tabular-nums mt-0.5">
                  Quedan: <strong className="text-slate-900">{stock}</strong>
                  {enCarrito > 0 && (
                    <span className="text-slate-800">
                      {' '}
                      (en venta: {enCarrito} · libres: {restanteTrasCarrito})
                    </span>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => agregarAlCarrito(cat.uuid)}
                disabled={restanteTrasCarrito === 0}
                className="border border-slate-900 bg-slate-900 text-white px-3.5 py-2 rounded-md text-xs font-semibold hover:bg-slate-800 disabled:border-slate-300 disabled:bg-slate-200 disabled:text-slate-500 shrink-0"
              >
                {stock === 0 ? 'Sin stock' : '+ Agregar'}
              </button>
            </div>
          );
        })}
      </section>

      {/* Registros de ventas filtrados por fecha y categoría */}
      <section className="space-y-2.5 border-t border-slate-300 pt-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-bold uppercase tracking-wide text-slate-800">
            Registros de ventas ({ventasFiltradas.length})
          </h2>
          {filterFecha && (
            <button
              type="button"
              onClick={() => setFilterFecha('')}
              className="text-[11px] font-semibold text-slate-700 underline"
            >
              Ver todas las fechas
            </button>
          )}
        </div>

        <div className="grid grid-cols-3 gap-1.5 text-center bg-slate-50 border border-slate-300 rounded-md p-2">
          <div>
            <div className="text-[10px] text-slate-600 font-semibold">Efectivo</div>
            <div className="text-xs font-bold text-slate-900 tabular-nums">
              S/ {resumenFiltrado.efectivo.toFixed(2)}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-slate-600 font-semibold">Yape</div>
            <div className="text-xs font-bold text-slate-900 tabular-nums">
              S/ {resumenFiltrado.yape.toFixed(2)}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-slate-600 font-semibold">Míos (S/ 0)</div>
            <div className="text-xs font-bold text-slate-900 tabular-nums">
              {resumenFiltrado.propios}
            </div>
          </div>
        </div>

        {ventasFiltradas.length === 0 ? (
          <p className="text-xs text-slate-600 border border-slate-300 rounded-md p-3">
            No hay registros de ventas para este filtro de fecha/categoría.
          </p>
        ) : (
          <ul className="space-y-2">
            {ventasFiltradas.map((v) => {
              const cat = categoriaMap.get(v.categoriaUuid);
              const isEditing = editingUuid === v.uuid;
              const metodo = v.metodoPago || 'efectivo';

              return (
                <li
                  key={v.uuid}
                  className="border border-slate-300 rounded-md p-3 bg-white space-y-2"
                >
                  {isEditing ? (
                    <div className="space-y-2 bg-slate-50 p-2.5 rounded-md border border-slate-300">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Cliente
                        </label>
                        <input
                          type="text"
                          value={editCliente}
                          onChange={(e) => setEditCliente(e.target.value)}
                          placeholder="Nombre del cliente (opcional)"
                          className="w-full border border-slate-400 rounded-md px-2.5 py-1 bg-white text-slate-900 text-xs"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                            Tipo / Pago
                          </label>
                          <select
                            value={editMetodo}
                            onChange={(e) =>
                              onChangeEditMetodo(
                                e.target.value as MetodoPago,
                                v.categoriaUuid
                              )
                            }
                            className="w-full border border-slate-400 rounded-md px-2 py-1 bg-white text-slate-900 text-xs"
                          >
                            <option value="efectivo">Efectivo</option>
                            <option value="yape">Yape</option>
                            <option value="cortesia">Uso propio (S/ 0)</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                            Precio (S/)
                          </label>
                          <input
                            type="number"
                            step="0.10"
                            min="0"
                            disabled={editMetodo === 'cortesia'}
                            value={editPrecio}
                            onChange={(e) => setEditPrecio(e.target.value)}
                            className="w-full border border-slate-400 rounded-md px-2 py-1 bg-white text-slate-900 text-xs tabular-nums disabled:bg-slate-200"
                          />
                        </div>
                      </div>

                      <div className="flex justify-end gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => setEditingUuid(null)}
                          className="flex items-center gap-1 border border-slate-400 bg-white text-slate-800 px-2 py-1 rounded-sm text-xs font-semibold"
                        >
                          <X className="w-3.5 h-3.5" />
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() => void saveEditRegistro(v)}
                          className="flex items-center gap-1 bg-slate-900 text-white px-2 py-1 rounded-sm text-xs font-semibold"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Guardar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-0.5 text-xs">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-sm text-slate-900 tabular-nums">
                            S/ {v.precioUnitario.toFixed(2)}
                          </span>
                          <span className="font-semibold text-slate-700">
                            · {cat ? cat.nombre : `${v.horas}h`}
                          </span>
                          <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded-xs border border-slate-300 bg-slate-50 text-slate-800">
                            {labelMetodo(metodo)}
                          </span>
                        </div>

                        {v.cliente && (
                          <div className="text-slate-800">
                            Cliente: <strong>{v.cliente}</strong>
                          </div>
                        )}

                        <div className="text-[11px] text-slate-600 tabular-nums">
                          {new Date(v.fechaVenta).toLocaleString('es-PE')}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEditRegistro(v)}
                          title="Editar registro"
                          className="p-1.5 border border-slate-300 rounded-md text-slate-700 hover:bg-slate-100"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteRegistro(v)}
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