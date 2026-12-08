import { Component, OnInit, inject, input, signal, computed } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { Observable, forkJoin } from 'rxjs';
import { UsuariosService } from '../../../core/services/usuarios.service';
import { SesionService } from '../../../core/services/sesion.service';
import {
  UsuarioDetalle,
  Aplicacion,
  RespuestaCambio
} from '../../../core/models/usuario.model';
import { RegistroBitacora } from '../../../core/models/bitacora.model';
import { leerErrores } from '../../../core/utils/errores';
import { formatearFechaHora } from '../../../core/utils/fechas';
import { iniciales, claseColor } from '../../../core/utils/avatar';

// Código de esta aplicación en tbl_aplicaciones (nadie cambia sus propios roles de aquí)
const CODIGO_CONTROL_USUARIOS = 'CONTROL_USUARIOS';

// Cuántos cambios recientes se muestran abajo
const CAMBIOS_RECIENTES = 10;

// Un rol que se puede marcar en un bloque
interface CasillaRol {
  id: number;
  nombre: string;
  descripcion: string | null;
  activo: boolean;
}

// Un bloque de la ficha: una aplicación con las casillas de sus roles
interface BloqueAplicacion {
  id: number;
  nombre: string;
  esNuevo: boolean;              // true = todavía no tiene acceso (se está agregando)
  casillas: CasillaRol[];
  rolesOriginales: number[];     // los que tiene guardados
  rolesMarcados: number[];       // los que están marcados ahora
  hayCambios: boolean;
  motivoBloqueo: string;         // '' = se puede cambiar
}

// Mensaje con el resultado de la última acción.
// idAplicacion: en qué bloque se muestra (null = arriba de la ficha)
interface Aviso {
  tipo: 'exito' | 'error' | 'info';
  texto: string;
  idAplicacion: number | null;
}

// Ventana de confirmación (desactivar, quitar acceso...)
interface Confirmacion {
  titulo: string;
  texto: string;
  boton: string;
  accion: () => void;
}

// Ficha de un usuario: sus datos, su estado, sus roles en cada aplicación
// y sus últimos cambios en la bitácora.
@Component({
  selector: 'app-ficha-usuario',
  imports: [FormsModule, RouterLink],
  templateUrl: './ficha-usuario.html',
  styleUrls: ['../../compartido.css', './ficha-usuario.css']
})
export class FichaUsuario implements OnInit {
  private usuariosService = inject(UsuariosService);
  private sesion = inject(SesionService);

  // Lo llena el router con el :id de la URL (withComponentInputBinding)
  readonly id = input.required<string>();

  // --- Permisos ---
  protected puedeEditar = computed(() => this.sesion.tienePermiso('usuarios.editar'));
  protected puedeAsignar = computed(() => this.sesion.tienePermiso('usuarios.asignar_roles'));
  protected puedeVerBitacora = computed(() => this.sesion.tienePermiso('bitacora.ver'));

  // --- Datos ---
  protected usuario = signal<UsuarioDetalle | null>(null);
  protected aplicaciones = signal<Aplicacion[]>([]);
  protected cambios = signal<RegistroBitacora[]>([]);
  protected cargando = signal(false);
  protected errorCarga = signal('');

  // --- Lo que el usuario va cambiando en pantalla ---
  protected nombreEditado = '';                                    // enlazado con [(ngModel)]
  protected editandoNombre = signal(false);                        // true = se ve el campo del nombre
  protected eligiendoAplicacion = signal(false);                   // true = se ve el selector "Dar acceso"
  protected marcados = signal<Record<number, number[]>>({});       // idAplicacion → roles marcados
  protected aplicacionesNuevas = signal<number[]>([]);             // aplicaciones que se están agregando
  protected guardando = signal(false);
  protected aviso = signal<Aviso | null>(null);
  protected confirmacion = signal<Confirmacion | null>(null);

  // Un bloque por aplicación: primero las que ya tiene, después las que se están agregando
  protected bloques = computed<BloqueAplicacion[]>(() => {
    const usuario = this.usuario();
    if (usuario === null) {
      return [];
    }

    const bloques: BloqueAplicacion[] = [];

    for (const acceso of usuario.aplicaciones) {
      const rolesOriginales = acceso.roles.map(rol => rol.id);
      bloques.push(this.armarBloque(acceso.id, acceso.nombre, acceso.activo, rolesOriginales, false));
    }

    for (const idAplicacion of this.aplicacionesNuevas()) {
      const aplicacion = this.aplicaciones().find(app => app.id === idAplicacion);
      if (aplicacion !== undefined) {
        bloques.push(this.armarBloque(aplicacion.id, aplicacion.nombre, aplicacion.activo, [], true));
      }
    }

    return bloques;
  });

  // Aplicaciones que se pueden agregar: activas y que todavía no tiene
  protected aplicacionesParaAgregar = computed(() => {
    const idsEnPantalla = this.bloques().map(bloque => bloque.id);
    return this.aplicaciones().filter(app => app.activo && !idsEnPantalla.includes(app.id));
  });

  ngOnInit(): void {
    this.cargarTodo();
  }

  // ---------------------------------------------------------------------
  // Carga
  // ---------------------------------------------------------------------

  protected cargarTodo(): void {
    this.cargando.set(true);
    this.errorCarga.set('');

    const idUsuario = Number(this.id());

    forkJoin({
      usuario: this.usuariosService.obtener(idUsuario),
      aplicaciones: this.usuariosService.listarAplicaciones()
    }).subscribe({
      next: (respuesta) => {
        this.mostrarUsuario(respuesta.usuario);
        this.aplicaciones.set(respuesta.aplicaciones);
        this.cargando.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.errorCarga.set(leerErrores(error, 'No se pudo cargar el usuario. Intente de nuevo.')[0]);
        this.cargando.set(false);
      }
    });

    this.cargarCambios();
  }

  // Vuelve a pedir el usuario después de guardar algo
  private recargarUsuario(): void {
    this.usuariosService.obtener(Number(this.id())).subscribe({
      next: (usuario) => this.mostrarUsuario(usuario),
      error: (error: HttpErrorResponse) => {
        this.mostrarAviso('error', leerErrores(error, 'No se pudo actualizar la ficha. Recargue la página.')[0], null);
      }
    });
    this.cargarCambios();
  }

  private mostrarUsuario(usuario: UsuarioDetalle): void {
    this.usuario.set(usuario);
    this.nombreEditado = usuario.nombre;
    this.marcados.set({});
    this.aplicacionesNuevas.set([]);
  }

  // Si no tiene permiso de ver la bitácora, esa parte no se muestra
  private cargarCambios(): void {
    if (!this.puedeVerBitacora()) {
      return;
    }
    this.usuariosService.ultimosCambios(Number(this.id()), CAMBIOS_RECIENTES).subscribe({
      next: (pagina) => this.cambios.set(pagina.registros)
    });
  }

  // ---------------------------------------------------------------------
  // Bloques de aplicaciones
  // ---------------------------------------------------------------------

  private armarBloque(idAplicacion: number, nombre: string, activa: boolean,
                      rolesOriginales: number[], esNuevo: boolean): BloqueAplicacion {
    const aplicacion = this.aplicaciones().find(app => app.id === idAplicacion);
    const rolesApp = aplicacion ? aplicacion.roles : [];

    // Se muestran los roles activos, y los inactivos solo si ya los tiene
    const casillas = rolesApp
      .filter(rol => rol.activo || rolesOriginales.includes(rol.id))
      .map(rol => ({ id: rol.id, nombre: rol.nombre, descripcion: rol.descripcion, activo: rol.activo }));

    const cambiados = this.marcados()[idAplicacion];
    const rolesMarcados = cambiados !== undefined ? cambiados : rolesOriginales;

    return {
      id: idAplicacion,
      nombre: nombre,
      esNuevo: esNuevo,
      casillas: casillas,
      rolesOriginales: rolesOriginales,
      rolesMarcados: rolesMarcados,
      hayCambios: !mismaLista(rolesOriginales, rolesMarcados),
      motivoBloqueo: this.motivoBloqueo(aplicacion ? aplicacion.codigo : '', activa)
    };
  }

  // Por qué no se pueden cambiar los roles de esta aplicación ('' = sí se puede)
  private motivoBloqueo(codigo: string, activa: boolean): string {
    const usuario = this.usuario();
    if (usuario !== null && usuario.es_usted && codigo === CODIGO_CONTROL_USUARIOS) {
      return 'No puede cambiar sus propios roles del Control de Usuarios. Pídale a otra persona de IT que lo haga.';
    }
    if (!activa) {
      return 'La aplicación está inactiva: no se pueden cambiar sus roles.';
    }
    return '';
  }

  protected sePuedeCambiar(bloque: BloqueAplicacion): boolean {
    return this.puedeAsignar() && bloque.motivoBloqueo === '' && !this.guardando();
  }

  // Marca o desmarca un rol
  protected alternarRol(bloque: BloqueAplicacion, idRol: number): void {
    let nuevos: number[];
    if (bloque.rolesMarcados.includes(idRol)) {
      nuevos = bloque.rolesMarcados.filter(id => id !== idRol);
    } else {
      nuevos = [...bloque.rolesMarcados, idRol];
    }
    this.marcados.set({ ...this.marcados(), [bloque.id]: nuevos });
  }

  // Deshace lo marcado en un bloque (y quita el bloque si era nuevo)
  protected descartar(bloque: BloqueAplicacion): void {
    const marcados = { ...this.marcados() };
    delete marcados[bloque.id];
    this.marcados.set(marcados);

    if (bloque.esNuevo) {
      this.aplicacionesNuevas.set(this.aplicacionesNuevas().filter(id => id !== bloque.id));
    }
  }

  // valor = el id elegido en el selector, como texto ('' = ninguno)
  protected agregarAplicacion(valor: string): void {
    if (valor === '') {
      return;
    }
    this.aplicacionesNuevas.set([...this.aplicacionesNuevas(), Number(valor)]);
    this.eligiendoAplicacion.set(false);
  }

  protected guardarRoles(bloque: BloqueAplicacion): void {
    const usuario = this.usuario()!;
    this.ejecutar(
      this.usuariosService.cambiarRoles(usuario.id, bloque.id, bloque.rolesMarcados),
      bloque.id
    );
  }

  protected pedirQuitarAcceso(bloque: BloqueAplicacion): void {
    const usuario = this.usuario()!;
    this.confirmacion.set({
      titulo: 'Quitar acceso a ' + bloque.nombre,
      texto: usuario.nombre + ' perderá todos sus roles en ' + bloque.nombre + ' y ya no podrá entrar a esa aplicación.',
      boton: 'Quitar acceso',
      accion: () => this.ejecutar(this.usuariosService.cambiarRoles(usuario.id, bloque.id, []), bloque.id)
    });
  }

  // ---------------------------------------------------------------------
  // Nombre y estado
  // ---------------------------------------------------------------------

  protected hayNombreNuevo(): boolean {
    const usuario = this.usuario();
    return usuario !== null && this.nombreEditado.trim() !== usuario.nombre;
  }

  // El nombre se edita al pulsar el lápiz
  protected abrirEdicionNombre(): void {
    this.editandoNombre.set(true);
  }

  protected cancelarEdicionNombre(): void {
    this.nombreEditado = this.usuario()?.nombre ?? '';
    this.editandoNombre.set(false);
  }

  protected guardarNombre(): void {
    const usuario = this.usuario()!;
    this.ejecutar(this.usuariosService.cambiarNombre(usuario.id, this.nombreEditado), null);
    this.editandoNombre.set(false);
  }

  protected pedirCambioDeEstado(): void {
    const usuario = this.usuario()!;

    if (usuario.activo) {
      this.confirmacion.set({
        titulo: 'Desactivar a ' + usuario.nombre,
        texto: 'Quedará bloqueado en TODAS las aplicaciones del Portal. Sus roles se conservan, por si se vuelve a activar.',
        boton: 'Desactivar',
        accion: () => this.ejecutar(this.usuariosService.cambiarEstado(usuario.id, false), null)
      });
    } else {
      this.confirmacion.set({
        titulo: 'Activar a ' + usuario.nombre,
        texto: 'Podrá volver a entrar a las aplicaciones en las que tiene roles.',
        boton: 'Activar',
        accion: () => this.ejecutar(this.usuariosService.cambiarEstado(usuario.id, true), null)
      });
    }
  }

  // ---------------------------------------------------------------------
  // Ayudantes
  // ---------------------------------------------------------------------

  protected confirmar(): void {
    const confirmacion = this.confirmacion();
    this.confirmacion.set(null);
    if (confirmacion !== null) {
      confirmacion.accion();
    }
  }

  // Manda un cambio al back, muestra el resultado y recarga la ficha
  private ejecutar(peticion: Observable<RespuestaCambio>, idAplicacion: number | null): void {
    this.guardando.set(true);
    this.aviso.set(null);

    peticion.subscribe({
      next: (respuesta) => {
        this.guardando.set(false);
        const tipo = respuesta.mensaje === 'Sin cambios' ? 'info' : 'exito';
        // Si quitó el acceso, el bloque desaparece: el aviso va arriba
        const enBloque = respuesta.mensaje === 'Acceso quitado' ? null : idAplicacion;
        this.mostrarAviso(tipo, respuesta.mensaje, enBloque);
        this.recargarUsuario();
      },
      error: (error: HttpErrorResponse) => {
        this.guardando.set(false);
        this.mostrarAviso('error', leerErrores(error, 'No se pudo guardar. Intente de nuevo.').join(' '), idAplicacion);
      }
    });
  }

  private mostrarAviso(tipo: Aviso['tipo'], texto: string, idAplicacion: number | null): void {
    this.aviso.set({ tipo: tipo, texto: texto, idAplicacion: idAplicacion });
  }

  protected avisoDe(idAplicacion: number | null): Aviso | null {
    const aviso = this.aviso();
    if (aviso === null || aviso.idAplicacion !== idAplicacion) {
      return null;
    }
    return aviso;
  }

  protected fecha(texto: string): string {
    return formatearFechaHora(texto);
  }

  protected iniciales(nombre: string): string {
    return iniciales(nombre);
  }

  protected color(id: number): string {
    return claseColor(id);
  }
}

// true si las dos listas tienen los mismos ids (sin importar el orden)
function mismaLista(a: number[], b: number[]): boolean {
  return a.length === b.length && a.every(id => b.includes(id));
}
