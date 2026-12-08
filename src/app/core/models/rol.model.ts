// Datos de roles y permisos tal como los manda el back.

// Un rol de una aplicación (GET /api/aplicaciones/:id/roles)
export interface Rol {
  id: number;
  nombre: string;
  descripcion: string | null;
  activo: boolean;
  es_defecto_app: boolean;   // rol automático de la aplicación (solo se muestra)
  usuarios: number;          // cuántos usuarios ACTIVOS lo tienen
  permisos: number[];        // ids de sus permisos
}

export interface RolesDeAplicacion {
  aplicacion: { id: number; nombre: string; codigo: string; activo: boolean };
  roles: Rol[];
}

// Un permiso de la aplicación (GET /api/aplicaciones/:id/permisos)
export interface Permiso {
  id: number;
  nombre: string;              // 'pases.crear'
  descripcion: string | null;
  grupo: string;               // la parte antes del punto: 'pases'
}

// Datos que se mandan al crear o editar un rol
export interface DatosRol {
  nombre: string;
  descripcion: string;
}

// Respuesta al activar, desactivar o cambiar permisos: trae cuántos usuarios tiene el rol
export interface RespuestaCambioRol {
  mensaje: string;
  usuarios?: number;
}
