'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Plus, Minus, Trash2, ShoppingBag, CheckCircle2 } from 'lucide-react';
import { db, type Bloque, type Categoria, type Venta } from '@/lib/dexie';

function stockFor(categoriaUuid: string, bloques: Bloque[]): number {
  return bloques
    .filter((b) => b.categoriaUuid === categoriaUuid)
    .reduce((acc, b) => acc + (b.cantidadDisponible || 0), 0);
}

export default function Home() {
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [bloques, setBloques] = useState<Bloque[]>([]);
  const [ultimaVenta, setUltimaVenta] = useState<Venta | null>(null);
  const [todayProfit, setTodayProfit] = useState<number>(0);
  const [todayTicketsCount, setTodayTicketsCount] = useState<number>(0);
  const [carrito, setCarrito] = useState<Record<string, number>>({});
  const [confirmando, setConfirmando] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    const [cats, bs, vs] = await Promise.all([
      db.categorias.toArray(),
      db.bloques.toArray(),
      db.ventas.toArray(),
    ]);

    const orderedCats = [...cats].sort((a, b) => a.precio - b.precio);
    setCategorias(orderedCats);
    setBloques(bs);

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

  const totalStockGeneral = useMemo(
    () => bloques.reduce((acc, b) => acc + (b.cantidadDisponible || 0), 0),
    [bloques]
  );

  const itemsCarrito = useMemo(() => {
    return categorias
      .map((cat) => {
        const cantidad = carrito[cat.uuid] || 0;
        const disponible = stockFor(cat.uuid, bloques);
        return {
          categoria: cat,
          cantidad,
          disponible,
          subtotal: cantidad * cat.precio,
        };
      })
      .filter((item) => item.cantidad > 0);
  }, [categorias, carrito, bloques]);

  const totalCarrito = useMemo(
    () => itemsCarrito.reduce((acc, item) => acc + item.subtotal, 0),
    [itemsCarrito]
  );

  const totalTicketsCarrito = useMemo(
    () => itemsCarrito.reduce((acc, item) => acc + item.cantidad, 0),
    [itemsCarrito]
  );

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
    setErrorMsg(null);
  }

  async function confirmarVentaCarrito() {
    if (itemsCarrito.length === 0) return;
    setConfirmando(true);
    setErrorMsg(null);
    setFeedback(null);

    try {
      const now = new Date().toISOString();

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
                precioUnitario: item.categoria.precio,
                horas: item.categoria.horas,
                fechaVenta: now,
                updatedAt: now,
              });
            }

            restantePorDescontar -= descontarAqui;
          }
        }
      });

      const resumen = itemsCarrito
        .map((i) => `${i.cantidad}× S/ ${i.categoria.precio.toFixed(2)}`)
        .join(' + ');

      setCarrito({});
      setFeedback(
        `Venta cobrada: ${resumen} = Total S/ ${totalCarrito.toFixed(2)}`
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
      `Última venta anulada (S/ ${targetVenta.precioUnitario.toFixed(2)}). Stock devuelto.`
    );
    await loadData();
  }

  return (
    <main className="p-4 pb-10 space-y-4 bg-white text-slate-900">
      {/* Encabezado y métricas rápidas del día */}
      <header className="border-b border-slate-300 pb-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Vender Tickets</h1>
            <p className="text-xs text-slate-600">
              Agrega varios tickets a la venta y confirma el cobro total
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

      {/* Lista de venta actual (para vender 2 de S/ 1 + 1 de S/ 4, etc.) */}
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

        {itemsCarrito.length === 0 ? (
          <p className="text-xs text-slate-600">
            Toca <strong>Agregar</strong> en las tarifas de abajo para armar el pedido del
            cliente.
          </p>
        ) : (
          <div className="space-y-2">
            <ul className="divide-y divide-slate-200 border border-slate-300 rounded-md bg-white">
              {itemsCarrito.map(({ categoria, cantidad, subtotal }) => (
                <li
                  key={categoria.uuid}
                  className="p-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900">
                      S/ {categoria.precio.toFixed(2)} — {categoria.nombre}
                    </div>
                    <div className="text-slate-600 tabular-nums">
                      {cantidad} × S/ {categoria.precio.toFixed(2)} ={' '}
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
              ))}
            </ul>

            <div className="flex items-center justify-between border-t border-slate-300 pt-2.5">
              <span className="text-sm font-bold text-slate-900">Total a cobrar:</span>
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
                : `Confirmar Venta — S/ ${totalCarrito.toFixed(2)}`}
            </button>
          </div>
        )}
      </section>

      {/* Deshacer última venta registrada */}
      {ultimaVenta && (
        <div className="flex items-center justify-between border border-slate-300 rounded-md px-3 py-2 bg-white text-xs">
          <span className="text-slate-700 tabular-nums">
            Última venta: <strong>S/ {ultimaVenta.precioUnitario.toFixed(2)}</strong> (
            {ultimaVenta.horas}h)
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

      {/* Tarifas y stock por categoría */}
      <section className="space-y-2.5">
        <h2 className="text-xs font-bold uppercase tracking-wide text-slate-700">
          Stock por categoría (S/ 0.50 a S/ 4.00)
        </h2>

        {categorias.map((cat) => {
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
    </main>
  );
}