import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  UsuarioEnLista,
  UsuarioDetalle,
  FiltrosUsuarios,
  RespuestaCambio,
  RespuestaCreacion,
  Aplicacion
} from '../models/usuario.model';
import { PaginaBitacora } from '../models/bitacora.model';

// Llamadas al back para la pantalla de Usuarios.
// Cada función solo hace la petición; las pantallas deciden qué mostrar.
@Injectable({ providedIn: 'root' })
export class UsuariosService {
  private http = inject(HttpClient);
  private url = environment.urlApi + '/api';

  // ---- Consultas ----

  // Lista de usuarios. La búsqueda por texto se hace en la pantalla (es instantánea).
  listar(filtros: FiltrosUsuarios): Observable<UsuarioEnLista[]> {
    let parametros = new HttpParams();
    if (filtros.aplicacionId !== null) {
      parametros = parametros.set('aplicacion', filtros.aplicacionId);
    }
    if (filtros.activo !== null) {
      parametros = parametros.set('activo', filtros.activo);
    }
    return this.http.get<UsuarioEnLista[]>(this.url + '/usuarios', { params: parametros });
  }

  obtener(idUsuario: number): Observable<UsuarioDetalle> {
    return this.http.get<UsuarioDetalle>(this.url + '/usuarios/' + idUsuario);
  }

  // Todas las aplicaciones con sus roles (para los filtros y las casillas)
  listarAplicaciones(): Observable<Aplicacion[]> {
    return this.http.get<Aplicacion[]>(this.url + '/aplicaciones');
  }

  // Últimos cambios hechos a un usuario
  ultimosCambios(idUsuario: number, cuantos: number): Observable<PaginaBitacora> {
    const parametros = new HttpParams()
      .set('tipo', 'USUARIO')
      .set('objeto', idUsuario)
      .set('tamano', cuantos);
    return this.http.get<PaginaBitacora>(this.url + '/bitacora', { params: parametros });
  }

  // ---- Cambios ----

  // Crea el usuario sin accesos; los accesos se dan después en su ficha
  crear(nombre: string, correo: string): Observable<RespuestaCreacion> {
    return this.http.post<RespuestaCreacion>(this.url + '/usuarios', { nombre: nombre, correo: correo });
  }

  cambiarNombre(idUsuario: number, nombre: string): Observable<RespuestaCambio> {
    return this.http.put<RespuestaCambio>(this.url + '/usuarios/' + idUsuario, { nombre: nombre });
  }

  // Activar o desactivar (en TODAS las aplicaciones)
  cambiarEstado(idUsuario: number, activo: boolean): Observable<RespuestaCambio> {
    return this.http.put<RespuestaCambio>(this.url + '/usuarios/' + idUsuario + '/estado', { activo: activo });
  }

  // Deja al usuario con exactamente estos roles en la aplicación. [] = quitar el acceso.
  cambiarRoles(idUsuario: number, idAplicacion: number, idsRoles: number[]): Observable<RespuestaCambio> {
    return this.http.put<RespuestaCambio>(
      this.url + '/usuarios/' + idUsuario + '/aplicaciones/' + idAplicacion + '/roles',
      { roles: idsRoles }
    );
  }
}
