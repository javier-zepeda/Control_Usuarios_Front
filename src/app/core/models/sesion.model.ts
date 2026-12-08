// Perfil del usuario en el Control de Usuarios (GET /api/sesion/perfil)
export interface Perfil {
  id: number;
  nombre: string;
  correo: string;
  roles: string[];
  permisos: string[];
}
