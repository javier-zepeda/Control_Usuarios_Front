import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { FiltrosBitacora, PaginaBitacora } from '../models/bitacora.model';

// Cuántos cambios trae cada página
export const TAMANO_PAGINA_BITACORA = 50;

// Llamadas al back para la pantalla de Bitácora.
@Injectable({ providedIn: 'root' })
export class BitacoraService {
  private http = inject(HttpClient);
  private url = environment.urlApi + '/api/bitacora';

  // Solo se mandan los filtros que tienen valor
  listar(filtros: FiltrosBitacora): Observable<PaginaBitacora> {
    let parametros = new HttpParams()
      .set('pagina', filtros.pagina)
      .set('tamano', TAMANO_PAGINA_BITACORA);

    if (filtros.desde !== null) {
      parametros = parametros.set('desde', filtros.desde);
    }
    if (filtros.hasta !== null) {
      parametros = parametros.set('hasta', filtros.hasta);
    }
    if (filtros.aplicacionId !== null) {
      parametros = parametros.set('aplicacion', filtros.aplicacionId);
    }
    if (filtros.accion !== null) {
      parametros = parametros.set('accion', filtros.accion);
    }
    if (filtros.usuarioId !== null) {
      parametros = parametros.set('usuario', filtros.usuarioId);
    }

    return this.http.get<PaginaBitacora>(this.url, { params: parametros });
  }
}
