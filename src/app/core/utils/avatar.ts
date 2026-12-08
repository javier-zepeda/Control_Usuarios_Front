// Ayudantes para los círculos con iniciales y las etiquetas de color.

// Cuántos colores hay (clases .color-0 ... .color-5 en pages/compartido.css)
const CANTIDAD_COLORES = 6;

// "Javier Alberto Zepeda Aguirre" → "JZ";  "Ana Ramírez" → "AR"
export function iniciales(nombre: string): string {
  const palabras = nombre.trim().split(/\s+/).filter(palabra => palabra !== '');
  if (palabras.length === 0) {
    return '?';
  }
  if (palabras.length === 1) {
    return palabras[0].slice(0, 2).toUpperCase();
  }
  // Con 4 palabras (2 nombres + 2 apellidos) se usa el primer apellido
  const apellido = palabras.length >= 4 ? palabras[2] : palabras[palabras.length - 1];
  return (palabras[0][0] + apellido[0]).toUpperCase();
}

// Un color fijo para cada id: la misma persona o aplicación siempre sale del mismo color
export function claseColor(id: number): string {
  return 'color-' + (Math.abs(id) % CANTIDAD_COLORES);
}
