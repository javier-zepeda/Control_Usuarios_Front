import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { RolesDeAplicacion, Permiso, DatosRol, RespuestaCambioRol } from '../models/rol.model';
import { RespuestaCreacion } from '../models/usuario.model';
import { PaginaBitacora } from '../models/bitacora.model';

// Llamadas al back para la pantalla de Roles y permisos.
@Injectable({ providedIn: 'root' })
export class RolesService {
  private http = inject(HttpClient);
  private url = environment.urlApi + '/api';

  // ---- Consultas ----

  listarRoles(idAplicacion: number): Observable<RolesDeAplicacion> {
    return this.http.get<RolesDeAplicacion>(this.url + '/aplicaciones/' + idAplicacion + '/roles');
  }

  listarPermisos(idAplicacion: number): Observable<Permiso[]> {
    return this.http.get<Permiso[]>(this.url + '/aplicaciones/' + idAplicacion + '/permisos');
  }

  // Últimos cambios hechos a un rol
  ultimosCambios(idRol: number, cuantos: number): Observable<PaginaBitacora> {
    const parametros = new HttpParams()
      .set('tipo', 'ROL')
      .set('objeto', idRol)
      .set('tamano', cuantos);
    return this.http.get<PaginaBitacora>(this.url + '/bitacora', { params: parametros });
  }

  // ---- Cambios ----

  // Crea un rol activo y sin permisos
  crear(idAplicacion: number, datos: DatosRol): Observable<RespuestaCreacion> {
    return this.http.post<RespuestaCreacion>(this.url + '/aplicaciones/' + idAplicacion + '/roles', datos);
  }

  editar(idRol: number, datos: DatosRol): Observable<RespuestaCambioRol> {
    return this.http.put<RespuestaCambioRol>(this.url + '/roles/' + idRol, datos);
  }

  cambiarEstado(idRol: number, activo: boolean): Observable<RespuestaCambioRol> {
    return this.http.put<RespuestaCambioRol>(this.url + '/roles/' + idRol + '/estado', { activo: activo });
  }

  // Deja el rol con exactamente estos permisos
  cambiarPermisos(idRol: number, idsPermisos: number[]): Observable<RespuestaCambioRol> {
    return this.http.put<RespuestaCambioRol>(this.url + '/roles/' + idRol + '/permisos', { permisos: idsPermisos });
  }

  // La descripción es del permiso: se ve en todos los roles de la aplicación
  cambiarDescripcionPermiso(idPermiso: number, descripcion: string): Observable<RespuestaCambioRol> {
    return this.http.put<RespuestaCambioRol>(this.url + '/permisos/' + idPermiso, { descripcion: descripcion });
  }
}
