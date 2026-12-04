import { db } from './dexie';

export type LocalStatus = 'local-only';

export function getLocalStatus(): LocalStatus {
  return 'local-only';
}

/** Exporta toda la base de datos local (cuentas, categorías, bloques y ventas) a JSON */
export async function exportBackup(): Promise<string> {
  const data = {
    version: 3,
    exportedAt: new Date().toISOString(),
    cuentas: await db.cuentas.toArray(),
    categorias: await db.categorias.toArray(),
    bloques: await db.bloques.toArray(),
    ventas: await db.ventas.toArray(),
  };
  return JSON.stringify(data, null, 2);
}

/** Importa datos desde un JSON de respaldo (limpia las tablas locales primero) */
export async function importBackup(json: string): Promise<void> {
  const parsed = JSON.parse(json) as {
    cuentas?: unknown[];
    categorias?: unknown[];
    bloques?: unknown[];
    ventas?: unknown[];
  };

  if (
    !Array.isArray(parsed.categorias) ||
    !Array.isArray(parsed.bloques) ||
    !Array.isArray(parsed.ventas)
  ) {
    throw new Error('Estructura de respaldo inválida');
  }

  await db.transaction(
    'rw',
    [db.cuentas, db.categorias, db.bloques, db.ventas],
    async () => {
      if (Array.isArray(parsed.cuentas) && parsed.cuentas.length > 0) {
        await db.cuentas.clear();
        await db.cuentas.bulkPut(parsed.cuentas as never[]);
      }
      await db.categorias.clear();
      await db.bloques.clear();
      await db.ventas.clear();

      await db.categorias.bulkPut(parsed.categorias as never[]);
      await db.bloques.bulkPut(parsed.bloques as never[]);
      await db.ventas.bulkPut(parsed.ventas as never[]);
    }
  );
}

/** Retorna el total de registros locales guardados en bloques y ventas */
export async function countLocalRecords(): Promise<{
  bloques: number;
  ventas: number;
}> {
  const [bloques, ventas] = await Promise.all([
    db.bloques.count(),
    db.ventas.count(),
  ]);
  return { bloques, ventas };
}