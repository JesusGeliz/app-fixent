import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, ChevronLeft, ChevronRight, ChevronDown } from 'lucide-react';
import {
  celdasDelMes, diasDelRango, etiquetaRango, inicioDeDia, limitarRango, nombreDeMes, nombresDeDias, ordenarRango, sumarDias, sumarMeses, textoLargoDeDia, tituloDeMes,
} from '../utils/rangoPersonalizado';
import { CLASE_BOTON_PRIMARIO, CLASE_BOTON_SECUNDARIO } from './panel/estilosBoton';

/**
 * Calendario para elegir un rango de días (periodo «Personalizado» de Estadísticas y Exportación, RD-067). Se abre debajo de
 * su control (`anclaRef`), en un portal, con el estilo de `Desplegable`:
 *   · Se toca el primer día y luego el último (en cualquier orden); «Aplicar» confirma y «Cancelar» o Esc lo cierran sin cambios.
 *   · Flechas: día a día y semana a semana; Inicio/Fin: lunes y domingo de esa semana; Re Pág/Av Pág: mes anterior o siguiente
 *     (con Mayús, año); Enter o espacio eligen el día.
 *   · El título del mes abre una vista de meses con navegación por año.
 *   · No se pueden elegir días después de hoy ni, si hay `maximoDias`, rangos más largos que eso.
 *   · Cada celda mide 40 px (cómoda con el dedo) y el panel nunca pasa del ancho de la pantalla.
 *   · El cambio de mes usa la transición única `fx-cambio`, que se apaga con «Animaciones» apagado o «reducir movimiento».
 * Se monta solo mientras está abierto: su estado nace de las propiedades, sin efectos que lo sincronicen.
 */

const TEXTOS = {
  es: {
    titulo: 'Periodo personalizado', primero: 'Elige el primer día', segundo: 'Elige el último día', aplicar: 'Aplicar', cancelar: 'Cancelar',
    anterior: 'Mes anterior', siguiente: 'Mes siguiente', elegirMes: 'Elegir mes y año', anioAnterior: 'Año anterior', anioSiguiente: 'Año siguiente', volverADias: 'Volver a los días',
    dias: (n) => `${n} ${n === 1 ? 'día' : 'días'}`, maximo: (n) => `Máximo ${n} días`, hoy: 'hoy', inicio: 'inicio del periodo', fin: 'fin del periodo', sinElegir: 'Sin elegir',
  },
  en: {
    titulo: 'Custom period', primero: 'Pick the first day', segundo: 'Pick the last day', aplicar: 'Apply', cancelar: 'Cancel',
    anterior: 'Previous month', siguiente: 'Next month', elegirMes: 'Choose month and year', anioAnterior: 'Previous year', anioSiguiente: 'Next year', volverADias: 'Back to days',
    dias: (n) => `${n} ${n === 1 ? 'day' : 'days'}`, maximo: (n) => `Up to ${n} days`, hoy: 'today', inicio: 'start of the period', fin: 'end of the period', sinElegir: 'Not chosen',
  },
};

const ANCHO_PANEL = 320;
const BOTON_NAVEGACION = 'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-cyan-700 disabled:pointer-events-none disabled:opacity-40';

export default function CalendarioRango({ idioma, ahora, anclaRef, rangoInicial = null, maximoDias = null, alAplicar, alCerrar }) {
  const t = TEXTOS[idioma] ?? TEXTOS.es;
  const hoy = inicioDeDia(ahora);
  const [inicio, setInicio] = useState(rangoInicial?.desde ?? null);
  const [fin, setFin] = useState(rangoInicial?.hasta ?? null);
  const [sobre, setSobre] = useState(null);
  const [foco, setFoco] = useState(rangoInicial?.hasta ?? hoy);
  const [mes, setMes] = useState(sumarMeses(rangoInicial?.hasta ?? hoy, 0));
  const [vista, setVista] = useState('dias');
  const [anioDeMeses, setAnioDeMeses] = useState(new Date(rangoInicial?.hasta ?? hoy).getFullYear());
  const panelRef = useRef(null);
  const devolverFoco = useRef(false);

  // Un rango está «a medias» cuando ya se tocó el primer día y falta el último.
  const aMedias = inicio !== null && fin === null;
  const rango = inicio !== null && fin !== null ? { desde: inicio, hasta: fin } : null;
  const excede = (dia) => (aMedias && maximoDias !== null && diasDelRango(ordenarRango(inicio, dia)) > maximoDias);
  const deshabilitado = (dia) => dia > hoy || excede(dia);
  // La vista previa al pasar el cursor solo llega hasta donde se puede elegir.
  const vistoPrevio = aMedias && sobre !== null && !deshabilitado(sobre) ? ordenarRango(inicio, sobre) : null;

  // Posición debajo del control, alineada a su borde derecho y siempre dentro de la pantalla. Se escribe directo en el DOM
  // (no en estado) para no provocar un segundo dibujo y para poder repetirla al hacer scroll o redimensionar.
  const colocar = useCallback(() => {
    const panel = panelRef.current;
    const ancla = anclaRef.current?.getBoundingClientRect();
    if (!panel || !ancla) return;
    const ancho = panel.offsetWidth || ANCHO_PANEL;
    const alto = panel.offsetHeight;
    const izquierda = window.innerWidth < ancho + 24 ? (window.innerWidth - ancho) / 2 : Math.min(Math.max(8, ancla.right - ancho), window.innerWidth - ancho - 8);
    const abajo = ancla.bottom + 6;
    const cabeAbajo = abajo + alto <= window.innerHeight - 8;
    panel.style.left = `${Math.max(0, izquierda)}px`;
    panel.style.top = `${cabeAbajo || ancla.top < alto + 14 ? abajo : ancla.top - alto - 6}px`;
  }, [anclaRef]);

  useLayoutEffect(() => {
    colocar();
  }, [colocar, vista, mes]);

  // Al abrirse, el foco pasa al día de partida para poder seguir con el teclado.
  useEffect(() => {
    panelRef.current?.querySelector('[data-foco="si"]')?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const alPulsarFuera = (evento) => {
      if (panelRef.current?.contains(evento.target) || anclaRef.current?.contains(evento.target)) return;
      alCerrar();
    };
    document.addEventListener('mousedown', alPulsarFuera);
    window.addEventListener('resize', colocar);
    window.addEventListener('scroll', colocar, true);
    return () => {
      document.removeEventListener('mousedown', alPulsarFuera);
      window.removeEventListener('resize', colocar);
      window.removeEventListener('scroll', colocar, true);
    };
  }, [alCerrar, anclaRef, colocar]);

  // Tras una flecha que cambia de mes, el nuevo día enfocado existe solo después de dibujar: aquí se le devuelve el foco.
  useEffect(() => {
    if (!devolverFoco.current) return;
    devolverFoco.current = false;
    panelRef.current?.querySelector('[data-foco="si"]')?.focus({ preventScroll: true });
  }, [foco, mes, vista]);

  const elegirDia = (dia) => {
    if (deshabilitado(dia)) return;
    setFoco(dia);
    if (!aMedias) {
      setInicio(dia);
      setFin(null);
      return;
    }
    const ordenado = ordenarRango(inicio, dia);
    setInicio(ordenado.desde);
    setFin(ordenado.hasta);
  };

  const moverFoco = (destino) => {
    const dia = Math.min(destino, hoy);
    devolverFoco.current = true;
    setFoco(dia);
    setMes(sumarMeses(dia, 0));
  };

  const alPulsarTecla = (evento) => {
    const pasos = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (evento.key in pasos) {
      evento.preventDefault();
      moverFoco(sumarDias(foco, pasos[evento.key]));
    } else if (evento.key === 'Home' || evento.key === 'End') {
      evento.preventDefault();
      const delLunes = (new Date(foco).getDay() + 6) % 7;
      moverFoco(sumarDias(foco, evento.key === 'Home' ? -delLunes : 6 - delLunes));
    } else if (evento.key === 'PageUp' || evento.key === 'PageDown') {
      evento.preventDefault();
      const meses = (evento.shiftKey ? 12 : 1) * (evento.key === 'PageUp' ? -1 : 1);
      const base = new Date(foco);
      const destino = new Date(base.getFullYear(), base.getMonth() + meses, 1);
      const ultimo = new Date(destino.getFullYear(), destino.getMonth() + 1, 0).getDate();
      moverFoco(new Date(destino.getFullYear(), destino.getMonth(), Math.min(base.getDate(), ultimo)).getTime());
    }
    // Enter y espacio eligen el día por sí solos: cada día es un botón y su clic ya llama a `elegirDia`.
  };

  // Esc cierra solo el calendario; Tab se queda dentro del panel mientras está abierto.
  const alPulsarEnPanel = (evento) => {
    if (evento.key === 'Escape') {
      evento.preventDefault();
      evento.stopPropagation();
      alCerrar();
      return;
    }
    if (evento.key !== 'Tab') return;
    const enfocables = Array.from(panelRef.current?.querySelectorAll('button:not([disabled]), [tabindex="0"]') ?? []);
    if (enfocables.length === 0) return;
    const primero = enfocables[0];
    const ultimo = enfocables[enfocables.length - 1];
    if (evento.shiftKey && document.activeElement === primero) {
      evento.preventDefault();
      ultimo.focus();
    } else if (!evento.shiftKey && document.activeElement === ultimo) {
      evento.preventDefault();
      primero.focus();
    }
  };

  const irAMes = (n) => setMes((actual) => sumarMeses(actual, n));
  const celdas = celdasDelMes(mes);
  const nombres = nombresDeDias(idioma);
  const mesesActual = new Date(mes).getFullYear() * 12 + new Date(mes).getMonth();
  const mesDeHoy = new Date(hoy).getFullYear() * 12 + new Date(hoy).getMonth();

  const resumen = rango ? `${etiquetaRango(rango, idioma, ahora)} · ${t.dias(diasDelRango(rango))}` : aMedias ? `${etiquetaRango({ desde: inicio, hasta: inicio }, idioma, ahora)} → ${t.segundo.toLowerCase()}` : t.primero;

  const claseDia = (celda) => {
    const { ms, delMes } = celda;
    const esInicio = (rango && ms === rango.desde) || (aMedias && ms === inicio);
    const esFin = rango && ms === rango.hasta;
    const efectivo = rango ?? vistoPrevio;
    const dentro = efectivo && ms > efectivo.desde && ms < efectivo.hasta;
    const base = 'relative flex h-10 w-10 items-center justify-center text-sm tabular-nums transition-colors';
    if (esInicio || esFin) return `${base} rounded-lg bg-cyan-600 font-bold text-white`;
    if (dentro) return `${base} bg-cyan-50 font-semibold text-cyan-800`;
    if (deshabilitado(ms)) return `${base} cursor-not-allowed rounded-lg font-medium text-slate-300`;
    return `${base} rounded-lg font-medium ${delMes ? 'text-slate-700' : 'text-slate-400'} hover:bg-slate-100 ${ms === hoy ? 'ring-1 ring-inset ring-cyan-300' : ''}`;
  };

  return createPortal(
    <div
      ref={panelRef}
      role="dialog"
      aria-label={t.titulo}
      onKeyDown={alPulsarEnPanel}
      style={{ position: 'fixed', top: 0, left: 0, width: `min(${ANCHO_PANEL}px, calc(100vw - 1rem))` }}
      className="z-[300] rounded-2xl border border-slate-200 bg-white p-4 shadow-xl shadow-slate-900/10 animate-in fade-in zoom-in-95 duration-150"
    >
      <div className="mb-2 flex items-center justify-between gap-1">
        {vista === 'dias' ? (
          <>
            <button type="button" onClick={() => irAMes(-1)} aria-label={t.anterior} className={BOTON_NAVEGACION}><ChevronLeft className="h-4 w-4" aria-hidden="true" /></button>
            <button
              type="button"
              onClick={() => { setAnioDeMeses(new Date(mes).getFullYear()); setVista('meses'); }}
              aria-label={`${t.elegirMes}: ${tituloDeMes(mes, idioma)}`}
              className="inline-flex min-w-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-bold text-slate-900 transition-colors hover:bg-slate-100 hover:text-cyan-700"
            >
              <span className="fx-texto">{tituloDeMes(mes, idioma)}</span><ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
            </button>
            <button type="button" onClick={() => irAMes(1)} disabled={mesesActual >= mesDeHoy} aria-label={t.siguiente} className={BOTON_NAVEGACION}><ChevronRight className="h-4 w-4" aria-hidden="true" /></button>
          </>
        ) : (
          <>
            <button type="button" onClick={() => setAnioDeMeses((a) => a - 1)} aria-label={t.anioAnterior} className={BOTON_NAVEGACION}><ChevronLeft className="h-4 w-4" aria-hidden="true" /></button>
            <button type="button" onClick={() => setVista('dias')} aria-label={t.volverADias} className="rounded-lg px-2.5 py-1.5 text-sm font-bold text-slate-900 transition-colors hover:bg-slate-100 hover:text-cyan-700">{anioDeMeses}</button>
            <button type="button" onClick={() => setAnioDeMeses((a) => a + 1)} disabled={anioDeMeses >= new Date(hoy).getFullYear()} aria-label={t.anioSiguiente} className={BOTON_NAVEGACION}><ChevronRight className="h-4 w-4" aria-hidden="true" /></button>
          </>
        )}
      </div>

      {vista === 'meses' ? (
        <div key={`anio-${anioDeMeses}`} className="fx-cambio grid grid-cols-3 gap-1.5 py-1">
          {Array.from({ length: 12 }, (_, indice) => {
            const delFuturo = anioDeMeses * 12 + indice > mesDeHoy;
            const actual = anioDeMeses * 12 + indice === mesesActual;
            return (
              <button
                key={indice}
                type="button"
                disabled={delFuturo}
                aria-current={actual ? 'true' : undefined}
                onClick={() => { setMes(new Date(anioDeMeses, indice, 1).getTime()); setFoco(Math.min(new Date(anioDeMeses, indice, 1).getTime(), hoy)); setVista('dias'); }}
                className={`h-10 rounded-lg text-sm font-semibold transition-colors disabled:pointer-events-none disabled:text-slate-300 ${actual ? 'bg-cyan-50 text-cyan-800' : 'text-slate-700 hover:bg-slate-100 hover:text-cyan-700'}`}
              >
                {nombreDeMes(indice, idioma)}
              </button>
            );
          })}
        </div>
      ) : (
        <div key={mes} className="fx-cambio" role="grid" aria-label={tituloDeMes(mes, idioma)} onKeyDown={alPulsarTecla}>
          <div role="row" className="mb-1 grid grid-cols-7">
            {nombres.map((nombre, i) => <span key={i} role="columnheader" className="flex h-8 items-center justify-center text-[11px] font-bold uppercase tracking-wider text-slate-500">{nombre}</span>)}
          </div>
          {Array.from({ length: 6 }, (_, semana) => (
            <div key={semana} role="row" className="grid grid-cols-7">
              {celdas.slice(semana * 7, semana * 7 + 7).map((celda) => {
                const bloqueado = deshabilitado(celda.ms);
                const esInicio = (rango && celda.ms === rango.desde) || (aMedias && celda.ms === inicio);
                const esFin = rango && celda.ms === rango.hasta;
                const dentro = rango && celda.ms > rango.desde && celda.ms < rango.hasta;
                const estado = [celda.ms === hoy ? t.hoy : null, esInicio ? t.inicio : null, esFin ? t.fin : null].filter(Boolean).join(', ');
                return (
                  <div key={celda.ms} role="gridcell" aria-selected={Boolean(esInicio || esFin || dentro)} className="flex items-center justify-center">
                    <button
                      type="button"
                      tabIndex={celda.ms === foco ? 0 : -1}
                      data-foco={celda.ms === foco ? 'si' : undefined}
                      aria-disabled={bloqueado || undefined}
                      aria-label={`${textoLargoDeDia(celda.ms, idioma)}${estado ? `, ${estado}` : ''}`}
                      onClick={() => elegirDia(celda.ms)}
                      onMouseEnter={() => setSobre(celda.ms)}
                      onMouseLeave={() => setSobre(null)}
                      className={claseDia(celda)}
                    >
                      {celda.dia}
                    </button>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      )}

      <div className="mt-3 space-y-3 border-t border-slate-100 pt-3">
        <p className="flex items-start gap-2 text-xs font-semibold text-slate-600" aria-live="polite">
          <CalendarDays className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
          <span className="fx-texto">{resumen}{maximoDias !== null ? <span className="block font-medium text-slate-500">{t.maximo(maximoDias)}</span> : null}</span>
        </p>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={alCerrar} className={`${CLASE_BOTON_SECUNDARIO} !px-3.5 !py-2 !text-xs`}>{t.cancelar}</button>
          <button
            type="button"
            disabled={!rango}
            onClick={() => alAplicar(limitarRango(rango, { maximo: hoy, maximoDias }))}
            className={`${CLASE_BOTON_PRIMARIO} !px-4 !py-2 !text-xs`}
          >
            {t.aplicar}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
