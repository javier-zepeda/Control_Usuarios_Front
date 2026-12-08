// Bitácora del Control de Usuarios tal como la manda el back (GET /api/bitacora).

// Un cambio registrado
export interface RegistroBitacora {
  id: number;
  fecha: string;                  // "2026-11-20T10:15:00", hora de Guatemala
  usuario_id: number;             // quién hizo el cambio
  correo: string;
  usuario_nombre: string | null;
  accion: string;                 // 'ROL_CREAR', 'USUARIO_EDITAR', ...
  aplicacion_id: number | null;
  aplicacion_nombre: string | null;
  tipo_objeto: string;            // 'USUARIO', 'ROL' o 'PERMISO'
  objeto_id: number;
  descripcion: string;
  antes: Record<string, unknown> | null;     // cómo estaba, por ejemplo { nombre: 'X' }
  despues: Record<string, unknown> | null;   // cómo quedó
}

// Una página de resultados
export interface PaginaBitacora {
  total: number;
  pagina: number;
  tamano: number;
  registros: RegistroBitacora[];
}

// Filtros de la pantalla de Bitácora. null = sin filtro
export interface FiltrosBitacora {
  desde: string | null;           // "2026-11-01"
  hasta: string | null;
  aplicacionId: number | null;
  accion: string | null;
  usuarioId: number | null;       // quién hizo el cambio
  pagina: number;
}

// Las acciones que guarda el back, con su nombre para mostrar
export const ACCIONES_BITACORA: { codigo: string; nombre: string }[] = [
  { codigo: 'USUARIO_CREAR', nombre: 'Creó un usuario' },
  { codigo: 'USUARIO_EDITAR', nombre: 'Cambió el nombre de un usuario' },
  { codigo: 'USUARIO_ACTIVAR', nombre: 'Activó un usuario' },
  { codigo: 'USUARIO_DESACTIVAR', nombre: 'Desactivó un usuario' },
  { codigo: 'ROLES_USUARIO_CAMBIAR', nombre: 'Cambió los roles de un usuario' },
  { codigo: 'ROL_CREAR', nombre: 'Creó un rol' },
  { codigo: 'ROL_EDITAR', nombre: 'Editó un rol' },
  { codigo: 'ROL_ACTIVAR', nombre: 'Activó un rol' },
  { codigo: 'ROL_DESACTIVAR', nombre: 'Desactivó un rol' },
  { codigo: 'PERMISOS_ROL_CAMBIAR', nombre: 'Cambió los permisos de un rol' },
  { codigo: 'PERMISO_DESCRIPCION', nombre: 'Cambió la descripción de un permiso' }
];
