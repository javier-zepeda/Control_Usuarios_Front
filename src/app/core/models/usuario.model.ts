// Datos de usuarios y aplicaciones tal como los manda el back (la bitácora está en bitacora.model.ts).

// ---------------------------------------------------------------------------
// Usuarios
// ---------------------------------------------------------------------------

// Una fila de la lista (GET /api/usuarios)
export interface UsuarioEnLista {
  id: number;
  nombre: string;
  correo: string;
  activo: boolean;
  aplicaciones: { id: number; codigo: string; nombre: string }[];   // a las que tiene acceso
}

// Un rol que el usuario tiene en una aplicación
export interface RolDelUsuario {
  id: number;
  nombre: string;
  activo: boolean;
}

// Una aplicación a la que el usuario tiene acceso, con sus roles
export interface AccesoDelUsuario {
  id: number;
  codigo: string;
  nombre: string;
  activo: boolean;
  roles: RolDelUsuario[];
}

// La ficha de un usuario (GET /api/usuarios/:id)
export interface UsuarioDetalle {
  id: number;
  nombre: string;
  correo: string;
  activo: boolean;
  es_usted: boolean;              // true si es la persona que tiene la sesión abierta
  aplicaciones: AccesoDelUsuario[];
}

// Filtros de la lista. null = sin filtro
export interface FiltrosUsuarios {
  aplicacionId: number | null;
  activo: boolean | null;
}

// Respuesta de los cambios: { mensaje: 'Roles actualizados' }, 'Sin cambios', ...
export interface RespuestaCambio {
  mensaje: string;
}

// Respuesta al crear un usuario
export interface RespuestaCreacion {
  mensaje: string;
  id: number;
}

// ---------------------------------------------------------------------------
// Aplicaciones (GET /api/aplicaciones)
// ---------------------------------------------------------------------------

export interface RolDeAplicacion {
  id: number;
  nombre: string;
  descripcion: string | null;
  activo: boolean;
  es_defecto_app: boolean;
}

export interface Aplicacion {
  id: number;
  nombre: string;
  codigo: string;
  activo: boolean;
  roles: RolDeAplicacion[];
}

