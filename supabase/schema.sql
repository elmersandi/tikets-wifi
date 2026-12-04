-- Supabase Schema for Ticket Wifi (Tickets)

-- Categories table
CREATE TABLE IF NOT EXISTS public.categorias (
  uuid UUID PRIMARY KEY,
  nombre TEXT NOT NULL,
  precio NUMERIC(10,2) NOT NULL CHECK (precio >= 0),
  horas INTEGER NOT NULL CHECK (horas > 0),
  activa BOOLEAN DEFAULT TRUE NOT NULL,
  synced BOOLEAN DEFAULT FALSE NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Blocks table
CREATE TABLE IF NOT EXISTS public.bloques (
  uuid UUID PRIMARY KEY,
  categoria_uuid UUID REFERENCES public.categorias(uuid) ON DELETE CASCADE,
  cantidad_inicial INTEGER NOT NULL DEFAULT 1 CHECK (cantidad_inicial > 0),
  cantidad_disponible INTEGER NOT NULL DEFAULT 1 CHECK (cantidad_disponible >= 0),
  fecha_creacion TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  nota TEXT,
  synced BOOLEAN DEFAULT FALSE NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Sales table
CREATE TABLE IF NOT EXISTS public.ventas (
  uuid UUID PRIMARY KEY,
  bloque_uuid UUID NOT NULL REFERENCES public.bloques(uuid) ON DELETE CASCADE,
  categoria_uuid UUID NOT NULL REFERENCES public.categorias(uuid) ON DELETE CASCADE,
  precio_unitario NUMERIC(10,2) NOT NULL CHECK (precio_unitario >= 0),
  horas INTEGER NOT NULL CHECK (horas > 0),
  fecha_venta TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  synced BOOLEAN DEFAULT FALSE NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Default categories seeding (if empty)
INSERT INTO public.categorias (nombre, precio, horas, activa, synced, updated_at) VALUES
('S/ 0.50 — 1 Hora', 0.50, 1, true, false, NOW()),
('S/ 1.00 — 2 Horas', 1.00, 2, true, false, NOW()),
('S/ 2.00 — 4 Horas', 2.00, 4, true, false, NOW()),
('S/ 3.00 — 7 Horas', 3.00, 7, true, false, NOW()),
('S/ 4.00 — 10 Horas', 4.00, 10, true, false, NOW());