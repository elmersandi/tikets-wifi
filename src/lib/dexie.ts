import Dexie, { type Table } from 'dexie';

export type MetodoPago = 'efectivo' | 'yape' | 'cortesia';

export interface CuentaLocal {
  id?: number;
  uuid: string;
  email: string; // Normalizado en minúsculas para evitar duplicados
  passwordHash: string; // Hash SHA-256 local (no texto plano)
  creadoEn: string;
  updatedAt: string;
}

export interface Categoria {
  id?: number;
  uuid: string;
  nombre: string;
  precio: number;
  horas: number;
  activa: boolean;
  updatedAt: string;
}

export interface Bloque {
  id?: number;
  uuid: string;
  categoriaUuid: string;
  cantidadInicial: number;
  cantidadDisponible: number;
  fechaCreacion: string;
  nota?: string;
  updatedAt: string;
}

export interface Venta {
  id?: number;
  uuid: string;
  bloqueUuid: string;
  categoriaUuid: string;
  precioUnitario: number;
  horas: number;
  fechaVenta: string;
  cliente?: string;
  metodoPago: MetodoPago;
  updatedAt: string;
}

export class WifiTicketsDB extends Dexie {
  cuentas!: Table<CuentaLocal>;
  categorias!: Table<Categoria>;
  bloques!: Table<Bloque>;
  ventas!: Table<Venta>;

  constructor() {
    super('WifiTicketsDB');

    this.version(3).stores({
      cuentas: '++id, &uuid, &email, creadoEn, updatedAt',
      categorias: '++id, &uuid, precio, horas, activa, updatedAt',
      bloques: '++id, &uuid, categoriaUuid, fechaCreacion, updatedAt',
      ventas: '++id, &uuid, bloqueUuid, categoriaUuid, fechaVenta, updatedAt',
    });

    this.version(4)
      .stores({
        cuentas: '++id, &uuid, &email, creadoEn, updatedAt',
        categorias: '++id, &uuid, precio, horas, activa, updatedAt',
        bloques: '++id, &uuid, categoriaUuid, fechaCreacion, updatedAt',
        ventas: '++id, &uuid, bloqueUuid, categoriaUuid, fechaVenta, metodoPago, updatedAt',
      })
      .upgrade((tx) => {
        return tx
          .table('ventas')
          .toCollection()
          .modify((v: Venta) => {
            if (!v.metodoPago) {
              v.metodoPago = v.precioUnitario === 0 ? 'cortesia' : 'efectivo';
            }
          });
      });
  }

  async seedDefaultCategories() {
    const count = await this.categorias.count();
    if (count > 0) return;

    const now = new Date().toISOString();
    await this.categorias.bulkAdd([
      {
        uuid: crypto.randomUUID(),
        nombre: '1 Hora',
        precio: 0.5,
        horas: 1,
        activa: true,
        updatedAt: now,
      },
      {
        uuid: crypto.randomUUID(),
        nombre: '2 Horas',
        precio: 1.0,
        horas: 2,
        activa: true,
        updatedAt: now,
      },
      {
        uuid: crypto.randomUUID(),
        nombre: '4 Horas',
        precio: 2.0,
        horas: 4,
        activa: true,
        updatedAt: now,
      },
      {
        uuid: crypto.randomUUID(),
        nombre: '7 Horas',
        precio: 3.0,
        horas: 7,
        activa: true,
        updatedAt: now,
      },
      {
        uuid: crypto.randomUUID(),
        nombre: '10 Horas',
        precio: 4.0,
        horas: 10,
        activa: true,
        updatedAt: now,
      },
    ]);
  }
}

export const db = new WifiTicketsDB();

export async function hashPassword(password: string): Promise<string> {
  const data = new TextEncoder().encode(password);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}