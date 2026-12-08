import { Routes } from '@angular/router';
import { ListaUsuarios } from './pages/usuarios/lista-usuarios/lista-usuarios';
import { FichaUsuario } from './pages/usuarios/ficha-usuario/ficha-usuario';
import { Roles } from './pages/roles/roles';
import { Bitacora } from './pages/bitacora/bitacora';

// Pantallas del Control de Usuarios.
// El back revisa los permisos en cada petición (usuarios.ver, roles.ver, bitacora.ver);
// el menú solo esconde lo que la persona no puede usar.
export const routes: Routes = [
  // Al entrar, se muestra la lista de usuarios
  { path: '', redirectTo: 'usuarios', pathMatch: 'full' },

  { path: 'usuarios', component: ListaUsuarios },
  { path: 'usuarios/:id', component: FichaUsuario },   // el :id llega a la ficha como input

  { path: 'roles', component: Roles },   // ?app= y ?rol= llegan como inputs

  { path: 'bitacora', component: Bitacora },   // los filtros (?desde=, ?aplicacion=...) llegan como inputs
  // Cualquier URL desconocida regresa a Usuarios
  { path: '**', redirectTo: 'usuarios' }
];
