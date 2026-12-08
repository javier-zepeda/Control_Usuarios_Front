import { Component, OnInit, inject, input, signal, computed, effect, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { Subscription } from 'rxjs';
import { BitacoraService, TAMANO_PAGINA_BITACORA } from '../../core/services/bitacora.service';
import { UsuariosService } from '../../core/services/usuarios.service';
import { SesionService } from '../../core/services/sesion.service';
import { RegistroBitacora, FiltrosBitacora, ACCIONES_BITACORA } from '../../core/models/bitacora.model';
import { Aplicacion, UsuarioEnLista } from '../../core/models/usuario.model';
import { leerErrores } from '../../core/utils/errores';
import { formatearFechaHora, fechaHaceDias } from '../../core/utils/fechas';

// Al entrar sin filtros se muestran los cambios de estos últimos días
const DIAS_POR_DEFECTO = 30;

// Un renglón del detalle: cómo estaba y cómo quedó un campo
interface CambioDeCampo {
  campo: string;
  antes: string;
  despues: string;
}

// A dónde lleva el enlace de un registro (al usuario, al rol...)
interface Enlace {
  texto: string;
  ruta: (string | number)[];
  parametros: Record<string, number> | null;
}

// Nombres para mostrar de los campos que guarda el back en antes/después
const NOMBRES_CAMPOS: Record<string, string> = {
  nombre: 'Nombre',
  correo: 'Correo',
  descripcion: 'Descripción',
  activo: 'Estado',
  roles: 'Roles',
  permisos: 'Permisos',
  accesos: 'Accesos'
};

const NOMBRES_TIPOS: Record<string, string> = {
  USUARIO: 'Usuario',
  ROL: 'Rol',
  PERMISO: 'Permiso'
};

// Bitácora: quién cambió qué y cuándo.
// Los filtros van en la URL: /bitacora?desde=2026-11-01&aplicacion=5&pagina=2
@Component({
  selector: 'app-bitacora',
  imports: [RouterLink],
  templateUrl: './bitacora.html',
  styleUrls: ['../compartido.css', './bitacora.css']
})
export class Bitacora implements OnInit {
  private bitacoraService = inject(BitacoraService);
  private usuariosService = inject(UsuariosService);
  private sesion = inject(SesionService);
  private router = inject(Router);

  // Los llena el router con los parámetros de la URL (withComponentInputBinding)
  readonly desde = input<string>();
  readonly hasta = input<string>();
  readonly aplicacion = input<string>();
  readonly accion = input<string>();
  readonly usuario = input<string>();
  readonly pagina = input<string>();

  // --- Permisos ---
  // La lista de aplicaciones la da el back con bitacora.ver (siempre la hay aquí);
  // la de usuarios ("Hecho por") solo con usuarios.ver, porque trae nombres y correos
  protected puedeVerUsuarios = computed(() => this.sesion.tienePermiso('usuarios.ver'));
  protected puedeVerRoles = computed(() => this.sesion.tienePermiso('roles.ver'));

  // --- Datos ---
  protected registros = signal<RegistroBitacora[]>([]);
  protected total = signal(0);
  protected aplicaciones = signal<Aplicacion[]>([]);
  protected usuarios = signal<UsuarioEnLista[]>([]);
  protected cargando = signal(false);
  protected errorCarga = signal('');
  protected abiertos = signal<number[]>([]);   // ids de los registros con el detalle abierto

  protected readonly acciones = ACCIONES_BITACORA;

  // Los filtros tal como vienen en la URL
  protected filtros = computed<FiltrosBitacora>(() => ({
    desde: textoONulo(this.desde()),
    hasta: textoONulo(this.hasta()),
    aplicacionId: leerNumero(this.aplicacion()),
    accion: textoONulo(this.accion()),
    usuarioId: leerNumero(this.usuario()),
    pagina: leerNumero(this.pagina()) ?? 1
  }));

  protected totalPaginas = computed(() => Math.max(1, Math.ceil(this.total() / TAMANO_PAGINA_BITACORA)));

  private peticion: Subscription | null = null;
  private primeraCarga = true;

  constructor() {
    // Cada vez que cambian los filtros de la URL, se piden los cambios al back
    effect(() => {
      const filtros = this.filtros();
      untracked(() => this.alCambiarFiltros(filtros));
    });
  }

  ngOnInit(): void {
    this.usuariosService.listarAplicaciones().subscribe({
      next: (aplicaciones) => this.aplicaciones.set(aplicaciones),
      error: () => this.aplicaciones.set([])
    });

    if (!this.puedeVerUsuarios()) {
      return;   // sin usuarios.ver no se muestra el selector "Hecho por"
    }

    this.usuariosService.listar({ aplicacionId: null, activo: null }).subscribe({
      next: (usuarios) => this.usuarios.set(usuarios),
      error: () => this.usuarios.set([])
    });
  }

  // ---------------------------------------------------------------------
  // Carga
  // ---------------------------------------------------------------------

  private alCambiarFiltros(filtros: FiltrosBitacora): void {
    // Al entrar sin ningún filtro, se ponen los últimos 30 días en la URL
    const sinFiltros = filtros.desde === null && filtros.hasta === null && filtros.aplicacionId === null
      && filtros.accion === null && filtros.usuarioId === null;

    if (this.primeraCarga && sinFiltros) {
      this.primeraCarga = false;
      this.irA({ desde: fechaHaceDias(DIAS_POR_DEFECTO) }, true);
      return;
    }

    this.primeraCarga = false;
    this.cargar();
  }

  protected cargar(): void {
    // Si había una petición sin terminar (filtros cambiados muy rápido), se cancela
    this.peticion?.unsubscribe();

    this.cargando.set(true);
    this.errorCarga.set('');
    this.abiertos.set([]);

    this.peticion = this.bitacoraService.listar(this.filtros()).subscribe({
      next: (pagina) => {
        this.registros.set(pagina.registros);
        this.total.set(pagina.total);
        this.cargando.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.registros.set([]);
        this.total.set(0);
        this.errorCarga.set(leerErrores(error, 'No se pudo cargar la bitácora. Intente de nuevo.').join(' '));
        this.cargando.set(false);
      }
    });
  }

  // ---------------------------------------------------------------------
  // Filtros (todo pasa por la URL)
  // ---------------------------------------------------------------------

  // Los parámetros de la URL que están puestos ahora
  private parametrosActuales(): Record<string, string | null> {
    return {
      desde: textoONulo(this.desde()),
      hasta: textoONulo(this.hasta()),
      aplicacion: textoONulo(this.aplicacion()),
      accion: textoONulo(this.accion()),
      usuario: textoONulo(this.usuario())
    };
  }

  // reemplazar = true: no deja la página anterior en el historial del navegador
  private irA(parametros: Record<string, string | number | null>, reemplazar = false): void {
    this.router.navigate(['/bitacora'], { queryParams: parametros, replaceUrl: reemplazar });
  }

  // Cambiar un filtro regresa a la página 1. Valor vacío = quitar el filtro.
  protected cambiarFiltro(nombre: string, valor: string): void {
    const parametros = this.parametrosActuales();
    parametros[nombre] = valor === '' ? null : valor;
    this.irA(parametros);
  }

  protected limpiarFiltros(): void {
    this.irA({ desde: fechaHaceDias(DIAS_POR_DEFECTO) });
  }

  protected irAPagina(numero: number): void {
    this.irA({ ...this.parametrosActuales(), pagina: numero > 1 ? numero : null });
  }

  // ---------------------------------------------------------------------
  // Para mostrar
  // ---------------------------------------------------------------------

  protected fecha(texto: string): string {
    return formatearFechaHora(texto);
  }

  protected nombreTipo(tipo: string): string {
    return NOMBRES_TIPOS[tipo] ?? tipo;
  }

  protected estaAbierto(registro: RegistroBitacora): boolean {
    return this.abiertos().includes(registro.id);
  }

  protected alternarDetalle(registro: RegistroBitacora): void {
    if (this.estaAbierto(registro)) {
      this.abiertos.set(this.abiertos().filter(id => id !== registro.id));
    } else {
      this.abiertos.set([...this.abiertos(), registro.id]);
    }
  }

  protected tieneDetalle(registro: RegistroBitacora): boolean {
    return registro.antes !== null || registro.despues !== null;
  }

  // Enlace al usuario, rol o permiso del registro (si la persona puede verlo)
  protected enlace(registro: RegistroBitacora): Enlace | null {
    if (registro.tipo_objeto === 'USUARIO' && this.puedeVerUsuarios()) {
      return { texto: 'Ver usuario', ruta: ['/usuarios', registro.objeto_id], parametros: null };
    }
    if (registro.aplicacion_id !== null && this.puedeVerRoles()) {
      if (registro.tipo_objeto === 'ROL') {
        return { texto: 'Ver rol', ruta: ['/roles'], parametros: { app: registro.aplicacion_id, rol: registro.objeto_id } };
      }
      if (registro.tipo_objeto === 'PERMISO') {
        return { texto: 'Ver permisos', ruta: ['/roles'], parametros: { app: registro.aplicacion_id } };
      }
    }
    return null;
  }

  // Los campos que cambiaron. Si no había "antes" (algo nuevo), se muestran todos.
  protected cambiosDeCampos(registro: RegistroBitacora): CambioDeCampo[] {
    const antes = registro.antes ?? {};
    const despues = registro.despues ?? {};
    const campos = [...new Set([...Object.keys(antes), ...Object.keys(despues)])];
    const cambios: CambioDeCampo[] = [];

    for (const campo of campos) {
      const textoAntes = registro.antes === null ? '—' : formatearValor(campo, antes[campo]);
      const textoDespues = registro.despues === null ? '—' : formatearValor(campo, despues[campo]);

      if (textoAntes !== textoDespues) {
        cambios.push({ campo: NOMBRES_CAMPOS[campo] ?? campo, antes: textoAntes, despues: textoDespues });
      }
    }
    return cambios;
  }
}

// ---------------------------------------------------------------------------
// Ayudantes
// ---------------------------------------------------------------------------

// Convierte un valor de antes/después en texto que se lee fácil
function formatearValor(campo: string, valor: unknown): string {
  if (valor === null || valor === undefined || valor === '') {
    return '(vacío)';
  }
  if (typeof valor === 'boolean') {
    if (campo === 'activo') {
      return valor ? 'Activo' : 'Inactivo';
    }
    return valor ? 'Sí' : 'No';
  }
  if (Array.isArray(valor)) {
    if (valor.length === 0) {
      return '(ninguno)';
    }
    return valor.map(elemento => formatearElemento(elemento)).join(', ');
  }
  if (typeof valor === 'object') {
    return JSON.stringify(valor);
  }
  return String(valor);
}

// Un elemento de una lista: texto, o un acceso { aplicacion, roles } al crear un usuario
function formatearElemento(elemento: unknown): string {
  if (typeof elemento === 'object' && elemento !== null && 'aplicacion' in elemento && 'roles' in elemento) {
    const acceso = elemento as { aplicacion: string; roles: string[] };
    return acceso.aplicacion + ' (' + acceso.roles.join(', ') + ')';
  }
  return String(elemento);
}

function textoONulo(valor: string | undefined): string | null {
  return valor === undefined || valor === '' ? null : valor;
}

// "12" → 12; vacío o mal escrito → null
function leerNumero(valor: string | undefined): number | null {
  if (valor === undefined || valor === '') {
    return null;
  }
  const numero = Number(valor);
  return Number.isInteger(numero) && numero > 0 ? numero : null;
}
