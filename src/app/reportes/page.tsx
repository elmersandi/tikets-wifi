'use client';

import { useEffect, useMemo, useState } from 'react';
import { FileSpreadsheet, Printer } from 'lucide-react';
import { db, type Categoria, type Venta } from '@/lib/dexie';

interface RankingItem {
  uuid: string;
  nombre: string;
  precio: number;
  count: number;
  totalSoles: number;
  pct: number;
}

interface DailyPoint {
  dateKey: string;
  label: string;
  total: number;
  tickets: number;
}

function toLocalDateKey(isoOrDate: Date | string): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export default function ReportesPage() {
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [ventas, setVentas] = useState<Venta[]>([]);
  const [filter, setFilter] = useState<string>('all');

  useEffect(() => {
    let active = true;

    async function load() {
      await db.seedDefaultCategories();
      const [cats, vs] = await Promise.all([
        db.categorias.toArray(),
        db.ventas.toArray(),
      ]);

      if (!active) return;
      setCategorias([...cats].sort((a, b) => a.precio - b.precio));
      setVentas(vs);
    }

    void load();
    return () => {
      active = false;
    };
  }, []);

  const filteredVentas = useMemo(() => {
    if (filter === 'all') return ventas;
    return ventas.filter((v) => v.categoriaUuid === filter);
  }, [ventas, filter]);

  const saldos = useMemo(() => {
    const efectivo = filteredVentas
      .filter((v) => (v.metodoPago || 'efectivo') === 'efectivo')
      .reduce((acc, v) => acc + (v.precioUnitario || 0), 0);

    const yape = filteredVentas
      .filter((v) => v.metodoPago === 'yape')
      .reduce((acc, v) => acc + (v.precioUnitario || 0), 0);

    const propios = filteredVentas.filter(
      (v) => v.metodoPago === 'cortesia' || v.precioUnitario === 0
    ).length;

    return {
      efectivo,
      yape,
      total: efectivo + yape,
      propios,
    };
  }, [filteredVentas]);

  const periodos = useMemo(() => {
    const now = new Date();
    const startOfDay = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    ).toISOString();

    const diffToMonday = (now.getDay() + 6) % 7;
    const startOfWeek = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - diffToMonday
    ).toISOString();

    const startOfMonth = new Date(
      now.getFullYear(),
      now.getMonth(),
      1
    ).toISOString();

    const sum = (arr: Venta[]) =>
      arr.reduce((acc, v) => acc + (v.precioUnitario || 0), 0);

    return {
      hoy: sum(filteredVentas.filter((v) => v.fechaVenta >= startOfDay)),
      semana: sum(filteredVentas.filter((v) => v.fechaVenta >= startOfWeek)),
      mes: sum(filteredVentas.filter((v) => v.fechaVenta >= startOfMonth)),
    };
  }, [filteredVentas]);

  // Gráfico de los últimos 7 días en hora local
  const dailySeries = useMemo<DailyPoint[]>(() => {
    const now = new Date();
    const points: DailyPoint[] = [];

    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
      const key = toLocalDateKey(d);
      const dayVentas = filteredVentas.filter(
        (v) => toLocalDateKey(v.fechaVenta) === key
      );

      points.push({
        dateKey: key,
        label: d.toLocaleDateString('es-PE', {
          day: '2-digit',
          month: '2-digit',
        }),
        total: dayVentas.reduce((acc, v) => acc + (v.precioUnitario || 0), 0),
        tickets: dayVentas.length,
      });
    }

    return points;
  }, [filteredVentas]);

  const maxDailyTotal = useMemo(
    () => Math.max(1, ...dailySeries.map((p) => p.total)),
    [dailySeries]
  );

  const { ranking, masVendido, menosVendido } = useMemo(() => {
    const totalTickets = filteredVentas.length;

    const ordered: RankingItem[] = categorias
      .map((c) => {
        const catVentas = filteredVentas.filter((v) => v.categoriaUuid === c.uuid);
        const count = catVentas.length;
        const totalSoles = catVentas.reduce(
          (acc, v) => acc + (v.precioUnitario || 0),
          0
        );
        return {
          uuid: c.uuid,
          nombre: c.nombre,
          precio: c.precio,
          count,
          totalSoles,
          pct: totalTickets > 0 ? Math.round((count / totalTickets) * 100) : 0,
        };
      })
      .sort((a, b) => b.count - a.count || b.precio - a.precio);

    if (totalTickets === 0 || ordered.length === 0) {
      return { ranking: ordered, masVendido: null, menosVendido: null };
    }

    const top = ordered[0];
    const withSales = ordered.filter((item) => item.count > 0);
    const lowest =
      withSales.length > 0 ? withSales[withSales.length - 1] : ordered[ordered.length - 1];

    return {
      ranking: ordered,
      masVendido: top.count > 0 ? top : null,
      menosVendido: lowest,
    };
  }, [categorias, filteredVentas]);

  function exportarExcelCSV() {
    const catMap = new Map<string, Categoria>(
      categorias.map((c) => [c.uuid, c])
    );

    const rows = [
      [
        'Fecha y Hora',
        'Cliente',
        'Tarifa',
        'Horas',
        'Método',
        'Monto (S/)',
        'UUID Venta',
      ],
      ...filteredVentas.map((v) => {
        const cat = catMap.get(v.categoriaUuid);
        return [
          new Date(v.fechaVenta).toLocaleString('es-PE'),
          v.cliente || '',
          cat ? cat.nombre : 'Ticket',
          String(v.horas),
          v.metodoPago || 'efectivo',
          v.precioUnitario.toFixed(2),
          v.uuid,
        ];
      }),
    ];

    const csvContent = rows
      .map((r) => r.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(';'))
      .join('\n');

    const blob = new Blob(['\uFEFF' + csvContent], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `reporte-ventas-${toLocalDateKey(new Date())}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function exportarPDF() {
    window.print();
  }

  return (
    <main className="p-4 pb-10 space-y-5 bg-white text-slate-900">
      <header className="border-b border-slate-300 pb-3 flex items-start justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Dashboard y Reportes</h1>
          <p className="text-xs text-slate-600">
            Saldo en Efectivo y Yape, períodos, gráfico diario, demanda y exportación
          </p>
        </div>

        <div className="flex items-center gap-1.5 print:hidden shrink-0">
          <button
            type="button"
            onClick={exportarExcelCSV}
            className="flex items-center gap-1 border border-slate-400 bg-slate-100 text-slate-900 px-2.5 py-1.5 rounded-md text-xs font-semibold hover:bg-slate-200"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Excel
          </button>
          <button
            type="button"
            onClick={exportarPDF}
            className="flex items-center gap-1 border border-slate-900 bg-slate-900 text-white px-2.5 py-1.5 rounded-md text-xs font-semibold hover:bg-slate-800"
          >
            <Printer className="w-3.5 h-3.5" />
            PDF
          </button>
        </div>
      </header>

      {/* Filtro por categoría */}
      <div>
        <label
          htmlFor="filtro-categoria"
          className="block text-xs font-semibold text-slate-800 mb-1"
        >
          Filtrar por tarifa / categoría
        </label>
        <select
          id="filtro-categoria"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="w-full border border-slate-400 rounded-md px-3 py-2 bg-white text-slate-900 text-sm"
        >
          <option value="all">Todas las tarifas (S/ 0.50 – S/ 4.00)</option>
          {categorias.map((c) => (
            <option key={c.uuid} value={c.uuid}>
              {c.nombre} — S/ {c.precio.toFixed(2)}
            </option>
          ))}
        </select>
      </div>

      {/* Saldo acumulado: Efectivo vs Yape vs Uso propio */}
      <section className="border border-slate-400 rounded-md p-3 bg-slate-50 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wide text-slate-800">
            Saldo por método de pago
          </span>
          <span className="text-xs font-bold text-slate-900 tabular-nums">
            Cobrado: S/ {saldos.total.toFixed(2)}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="border border-slate-300 rounded-md p-2.5 bg-white">
            <div className="text-xs font-medium text-slate-600">Efectivo</div>
            <div className="tabular-nums text-base font-bold text-slate-900 mt-0.5">
              S/ {saldos.efectivo.toFixed(2)}
            </div>
          </div>
          <div className="border border-slate-300 rounded-md p-2.5 bg-white">
            <div className="text-xs font-medium text-slate-600">Yape</div>
            <div className="tabular-nums text-base font-bold text-slate-900 mt-0.5">
              S/ {saldos.yape.toFixed(2)}
            </div>
          </div>
          <div className="border border-slate-300 rounded-md p-2.5 bg-white">
            <div className="text-xs font-medium text-slate-600">Míos (S/ 0)</div>
            <div className="tabular-nums text-base font-bold text-slate-900 mt-0.5">
              {saldos.propios} tk
            </div>
          </div>
        </div>
      </section>

      {/* Ganancias Hoy / Semana / Mes */}
      <section className="grid grid-cols-3 gap-2">
        <div className="border border-slate-300 rounded-md p-2.5 bg-slate-50">
          <div className="text-xs font-medium text-slate-600">Hoy</div>
          <div className="tabular-nums text-base font-bold text-slate-900 mt-0.5">
            S/ {periodos.hoy.toFixed(2)}
          </div>
        </div>
        <div className="border border-slate-300 rounded-md p-2.5 bg-slate-50">
          <div className="text-xs font-medium text-slate-600">Semana</div>
          <div className="tabular-nums text-base font-bold text-slate-900 mt-0.5">
            S/ {periodos.semana.toFixed(2)}
          </div>
        </div>
        <div className="border border-slate-300 rounded-md p-2.5 bg-slate-50">
          <div className="text-xs font-medium text-slate-600">Mes</div>
          <div className="tabular-nums text-base font-bold text-slate-900 mt-0.5">
            S/ {periodos.mes.toFixed(2)}
          </div>
        </div>
      </section>

      {/* Gráfico de ventas últimos 7 días */}
      <section className="border border-slate-300 rounded-md p-3.5 bg-slate-50 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">
            Gráfico de ventas (últimos 7 días)
          </h2>
          <span className="text-xs text-slate-600 tabular-nums">
            {filteredVentas.length} ventas totales
          </span>
        </div>

        <div className="grid grid-cols-7 gap-1.5 items-end h-36 pt-5 pb-1 px-1 border-b border-slate-300 bg-white rounded-md">
          {dailySeries.map((pt) => {
            const heightPct = Math.round((pt.total / maxDailyTotal) * 100);
            return (
              <div
                key={pt.dateKey}
                className="h-full flex flex-col items-center justify-end gap-1"
              >
                <span className="text-[10px] font-bold text-slate-800 tabular-nums">
                  {pt.total > 0 ? `S/${pt.total.toFixed(0)}` : '0'}
                </span>
                <div className="w-full max-w-7 h-24 flex items-end bg-slate-100 border border-slate-200 rounded-xs overflow-hidden">
                  <div
                    className="w-full bg-slate-900 transition-all"
                    style={{ height: `${pt.total > 0 ? Math.max(8, heightPct) : 0}%` }}
                    title={`${pt.label}: S/ ${pt.total.toFixed(2)} (${pt.tickets} tickets)`}
                  />
                </div>
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-7 gap-1.5 text-center">
          {dailySeries.map((pt) => (
            <div
              key={`${pt.dateKey}-lbl`}
              className="text-[11px] font-medium text-slate-700 tabular-nums"
            >
              {pt.label}
            </div>
          ))}
        </div>
      </section>

      {/* Más vendido y Menos vendido */}
      {(masVendido || menosVendido) && (
        <section className="grid grid-cols-1 gap-2.5">
          {masVendido && (
            <div className="border border-slate-400 bg-slate-50 rounded-md p-3">
              <div className="text-xs font-bold uppercase tracking-wide text-slate-800">
                Mayor demanda
              </div>
              <p className="text-sm text-slate-900 mt-1 tabular-nums">
                El plan de <span className="font-bold">{masVendido.nombre}</span> (S/{' '}
                {masVendido.precio.toFixed(2)}) lidera con{' '}
                <span className="font-bold">{masVendido.count}</span> tickets vendidos (S/{' '}
                {masVendido.totalSoles.toFixed(2)}).
              </p>
            </div>
          )}

          {menosVendido && (
            <div className="border border-amber-700 bg-amber-50 rounded-md p-3">
              <div className="text-xs font-bold uppercase tracking-wide text-amber-900">
                Menor rotación detectada
              </div>
              <p className="text-sm text-slate-900 mt-1 tabular-nums">
                El plan de <span className="font-semibold">{menosVendido.nombre}</span>{' '}
                (S/ {menosVendido.precio.toFixed(2)}) tiene menor salida ({menosVendido.count}{' '}
                ventas). Considera armar bloques más pequeños de este plan.
              </p>
            </div>
          )}
        </section>
      )}

      {/* Ranking por categoría */}
      <section className="space-y-2">
        <h2 className="text-sm font-bold text-slate-800">Ranking de Demanda</h2>
        {ranking.length === 0 ? (
          <p className="text-slate-600 text-sm border border-slate-300 rounded-md p-3">
            Sin categorías o ventas registradas todavía.
          </p>
        ) : (
          <ul className="space-y-2">
            {ranking.map((r) => {
              const isLowest = menosVendido?.uuid === r.uuid && filter === 'all';
              return (
                <li
                  key={r.uuid}
                  className={`border rounded-md p-3 ${
                    isLowest
                      ? 'border-amber-700 bg-amber-50'
                      : 'border-slate-300 bg-white'
                  }`}
                >
                  <div className="flex justify-between items-center text-sm">
                    <span className="font-semibold text-slate-900">
                      {r.nombre}{' '}
                      <span className="font-normal text-slate-600">
                        (S/ {r.precio.toFixed(2)})
                      </span>
                    </span>
                    <span className="tabular-nums font-semibold text-slate-900">
                      {r.count} ({r.pct}%) · S/ {r.totalSoles.toFixed(2)}
                    </span>
                  </div>
                  <div className="w-full bg-slate-200 h-2 rounded-sm mt-2 overflow-hidden border border-slate-300">
                    <div
                      className="bg-slate-800 h-full transition-all"
                      style={{ width: `${r.pct}%` }}
                    />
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