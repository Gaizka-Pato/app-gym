// Evolución del ciclo calculada en el móvil con sus propias series (antes solo se leía de la pestaña
// "Estimado vs realizado" del Excel, que se quedaba atrasada). Hace lo mismo que accionVsRealizado de la API:
// - estimado: los kg que pide el plan en cada columna (con el peso del cuerpo, las reps: máximo × %);
// - realizado: el peso de trabajo (el más repetido; si empatan, el mayor) de la última sesión de ese entreno y
//   columna; con el peso del cuerpo, la mejor serie en reps;
// - si ese día se cambió el ejercicio ("⇄ Cambiar"), con qué se hizo y lo que le tocaba con su propio 1RM.
// Solo el ciclo en curso: los anteriores siguen saliendo de lo que ya había en el Excel.
var Progreso = (function () {
  // El ciclo en curso empieza el día siguiente al último de la columna AMRAP del ciclo anterior.
  function inicioCiclo(hoyISO) {
    var f = hoyISO;
    for (var i = 0; i < 120; i++) {
      var antes = Calendario.sumarDias(f, -1);
      // Una rutina sin Excel que aún no había empezado: el ciclo arranca con ella.
      if (Calendario.porCalendario(antes).empieza && !Calendario.porCalendario(f).empieza) return f;
      if (Calendario.porCalendario(antes).columna === Calendario.COLUMNAS && Calendario.porCalendario(f).columna === 1) return f;
      f = antes;
    }
    return f;
  }

  // Días que dura un ciclo: 8 columnas × 4 entrenos × 2 días (uno sí y otro no).
  var DIAS_CICLO = Calendario.COLUMNAS * Calendario.ORDEN.length * 2;

  // Cuántos ciclos del calendario hay entre dos días (0 si caen en el mismo).
  function ciclosEntre(desde, hasta) {
    var a = Date.parse(inicioCiclo(desde)), b = Date.parse(inicioCiclo(hasta));
    return Math.round((b - a) / 86400000 / DIAS_CICLO);
  }

  // El ciclo en curso: el siguiente al último del Recopilatorio. Sin AMRAP (la rutina Torso/Pierna) el Recopilatorio
  // no suma ciclos, así que también se cuentan los ciclos del calendario que han pasado desde esa fila.
  function numeroDeCiclo(recopilatorio, hoyISO) {
    var n = 0, fecha = null;
    (recopilatorio || []).forEach(function (fila) {
      var m = String(fila.ciclo || '').match(/Ciclo\s+(\d+)/i);
      if (m && Number(m[1]) >= n) {
        n = Number(m[1]);
        var f = String(fila.fecha || '').slice(0, 10);
        fecha = /^\d{4}-\d{2}-\d{2}$/.test(f) ? f : null;
      }
    });
    var pasados = fecha && hoyISO && fecha < hoyISO ? ciclosEntre(fecha, hoyISO) : 0;
    return n + Math.max(1, pasados);
  }

  function masRepetido(cuentas, mayor) {
    var mejor = null;
    Object.keys(cuentas).forEach(function (k) {
      var v = cuentas[k];
      var n = mayor ? Number(k) : k;
      if (!mejor || v > mejor.veces || (mayor && v === mejor.veces && n > mejor.valor)) mejor = { valor: n, veces: v };
    });
    return mejor ? mejor.valor : null;
  }

  var guardado = { clave: null, valor: null };

  function calcular() {
    var propios = Almacen.datosPropios();
    var plan = Almacen.plan();
    if (!propios || !plan || !plan.entrenos) return null;
    var series = Almacen.series();
    var hoy = Almacen.hoyISO();
    // Lo mismo dos veces seguidas no se vuelve a calcular: la pantalla lo pide varias veces al pintarse.
    if (guardado.series === series && guardado.plan === plan && guardado.propios === propios && guardado.hoy === hoy) return guardado.valor;

    var ciclo = 'Ciclo ' + numeroDeCiclo(propios.recopilatorio, hoy);
    var inicio = inicioCiclo(hoy);
    var delCiclo = series.filter(function (s) { return s.fecha >= inicio && s.entreno && s.columna; });

    // Última fecha de cada sesión (entreno y columna), y lo hecho ese día en cada hueco del plan.
    var ultima = {};
    delCiclo.forEach(function (s) {
      var k = s.entreno + '|' + s.columna;
      if (!ultima[k] || s.fecha > ultima[k]) ultima[k] = s.fecha;
    });
    var huecos = {};
    delCiclo.forEach(function (s) {
      var sesion = s.entreno + '|' + s.columna;
      if (s.fecha !== ultima[sesion]) return;
      var clave = sesion + '|' + Grupos.normalizar(s.sustituye || s.ejercicio);
      var x = huecos[clave] || (huecos[clave] = { kgs: {}, reps: null, con: {} });
      if (s.sustituye && Grupos.normalizar(s.ejercicio) !== Grupos.normalizar(s.sustituye)) {
        x.con[s.ejercicio] = (x.con[s.ejercicio] || 0) + 1;
      }
      var kg = Number(s.kg);
      if (s.kg != null && s.kg !== '' && !isNaN(kg)) x.kgs[kg] = (x.kgs[kg] || 0) + 1;
      if (s.reps > 0 && (x.reps == null || s.reps > x.reps)) x.reps = Number(s.reps);
    });

    var ejercicios = [];
    var filas = [];
    for (var i = 0; i < Calendario.COLUMNAS; i++) {
      var sufijo = i + 1 === Calendario.COLUMNAS ? 'AMRAP' : 'col ' + (i + 1);
      filas.push({ etiqueta: ciclo + ' · ' + sufijo, ciclo: ciclo, columna: sufijo, objetivo: '', valores: {} });
    }
    Calendario.ORDEN.forEach(function (entreno) {
      (plan.entrenos[entreno] || []).forEach(function (ej) {
        if (ej.tipo !== 'principal') return;
        var corporal = Grupos.esCorporal(ej.nombre);
        if (ej.rm == null && !corporal) return;
        var nombre = (ej.nombreCorto || ej.nombre) + (corporal ? ' (reps)' : '');
        if (ejercicios.indexOf(nombre) < 0) ejercicios.push(nombre);
        var maximo = corporal ? Grupos.rmDe(Grupos.nombreReps(ej.nombreCorto || ej.nombre)) : null;
        ej.columnas.forEach(function (col, c) {
          var amrap = c + 1 === Calendario.COLUMNAS;
          var estimado = corporal
            ? (maximo > 0 ? (amrap ? maximo : Grupos.repsDesdeMaximo(maximo, col.detalle)) : null)
            : (col.kg != null ? col.kg : null);
          var x = huecos[entreno + '|' + (c + 1) + '|' + Grupos.normalizar(ej.nombre)];
          var realizado = x ? (corporal ? x.reps : masRepetido(x.kgs, true)) : null;
          var con = x ? masRepetido(x.con, false) : null;
          if (estimado == null && realizado == null) return;
          var valores = [estimado, realizado];
          if (con) {
            var rmCon = Grupos.rmParaCambio(con);
            valores.push({ con: con, toco: corporal || !(rmCon > 0) ? null : Grupos.kgDesdeRM(rmCon, col.detalle) });
          }
          // Un mismo ejercicio en dos entrenos: la primera vez que salga en esa columna.
          if (!filas[c].valores[nombre] || filas[c].valores[nombre][1] == null) filas[c].valores[nombre] = valores;
        });
      });
    });
    var valor = { ciclo: ciclo, inicio: inicio, ejercicios: ejercicios, filas: filas };
    guardado = { series: series, plan: plan, propios: propios, hoy: hoy, valor: valor };
    return valor;
  }

  // ---- Avance (él, 2026-12-01) ----
  // Los ejercicios sin progresión marcada (doble progresión) no tienen nada "previsto": solo se mira si mejoran.
  // Una marca por sesión que junta kg y reps: la mejor serie del día (Epley). Con el peso del cuerpo, las reps; con
  // lastre o con ayuda, lo que se mueve de verdad (el cuerpo más el lastre o menos la ayuda), así subir es mejorar.
  function claseDe(nombre) {
    if (Grupos.porTiempo(nombre)) return null;
    if (Grupos.esCorporal(nombre)) return 'reps';
    if (Grupos.esAsistido(nombre)) return 'ayuda';
    return /lastre|lastrad/.test(Grupos.normalizar(nombre)) ? 'lastre' : 'kg';
  }

  function marcaDe(clase, kg, reps, cuerpo) {
    kg = Number(kg) || 0;
    reps = Number(reps) || 0;
    if (!(reps > 0)) return 0;
    if (clase === 'reps') return reps;
    var mueve = clase === 'ayuda' ? cuerpo - kg : clase === 'lastre' ? cuerpo + kg : kg;
    return mueve > 0 ? mueve * (1 + reps / 30) : 0;
  }

  function textoMarca(clase, kg, reps) {
    var k = String(Math.round((Number(kg) || 0) * 100) / 100).replace('.', ',');
    return clase === 'reps' ? reps + ' reps' : (clase === 'ayuda' ? 'ayuda ' : clase === 'lastre' ? '+' : '') + k + ' × ' + reps;
  }

  // Cambio en % de la primera sesión a la última (sin la semana suave): sube, igual (±1 %) o baja.
  function resumirAvance(sesiones) {
    var buenas = sesiones.filter(function (x) { return !x.suave; });
    if (buenas.length < 2) return { pct: null, estado: null };
    var pct = Math.round((buenas[buenas.length - 1].v / buenas[0].v - 1) * 1000) / 10;
    return { pct: pct, estado: pct > 1 ? 'sube' : pct < -1 ? 'baja' : 'igual' };
  }

  // fuera: nombres de los principales del ciclo (ya tienen su gráfica), también lo hecho en su lugar.
  // [{ titulo, clase, sesiones: [{ f, v, t, suave }], pct, estado }], en el orden de la rutina.
  function avance(inicio, fin, fuera) {
    var limpio = function (n) { return String(n || '').replace(/^weak point:\s*/i, ''); };
    var sin = {};
    (fuera || []).forEach(function (n) { sin[Grupos.normalizar(n.replace(/ \(reps\)$/, ''))] = true; });
    var plan = Almacen.plan();
    var orden = {}, suaves = {}, n = 0;
    Calendario.ORDEN.forEach(function (entreno) {
      ((plan && plan.entrenos && plan.entrenos[entreno]) || []).forEach(function (ej) {
        var k = Grupos.normalizar(ej.nombreCorto || ej.nombre);
        if (orden[k] == null) orden[k] = n++;
        (ej.columnas || []).forEach(function (col, i) { if (/suave/i.test((col || {}).detalle || '')) suaves[entreno + '|' + (i + 1)] = true; });
      });
    });
    var cuerpo = Number((Almacen.cuerpo() || {}).peso) || 70;
    var por = {};
    Almacen.series().forEach(function (s) {
      if (!(s.fecha >= inicio && s.fecha < fin) || !s.ejercicio) return;
      var titulo = limpio(s.ejercicio);
      var k = Grupos.normalizar(titulo);
      if (sin[k] || (s.sustituye && sin[Grupos.normalizar(limpio(s.sustituye))])) return;
      var e = por[k] || (por[k] = { titulo: titulo, clase: claseDe(titulo), dias: {} });
      if (!e.clase) return;
      var v = marcaDe(e.clase, s.kg, s.reps, cuerpo);
      if (!(v > 0)) return;
      var d = e.dias[s.fecha];
      if (!d || v > d.v) d = e.dias[s.fecha] = { f: s.fecha, v: v, t: textoMarca(e.clase, s.kg, s.reps) };
      if (suaves[s.entreno + '|' + s.columna]) d.suave = true;
    });
    return Object.keys(por).map(function (k, i) {
      var e = por[k];
      var sesiones = Object.keys(e.dias).sort().map(function (f) {
        return Object.assign({}, e.dias[f], { v: Math.round(e.dias[f].v * 100) / 100 });
      });
      return Object.assign({ titulo: e.titulo, clase: e.clase, sesiones: sesiones, puesto: orden[k] != null ? orden[k] : 1000 + i }, resumirAvance(sesiones));
    }).filter(function (e) { return e.sesiones.length; })
      .sort(function (a, b) { return a.puesto - b.puesto; });
  }

  // La mejora general: la media de los que tienen dos sesiones o más; null si no hay.
  function mejoraGeneral(lista) {
    var con = lista.filter(function (e) { return e.pct != null; });
    if (!con.length) return null;
    return Math.round(con.reduce(function (t, e) { return t + e.pct; }, 0) / con.length * 10) / 10;
  }

  // Lo del ciclo en curso, para lo que se enseña en Social.
  function avanceDeAhora() {
    var hoy = Almacen.hoyISO();
    var inicio = inicioCiclo(hoy);
    var propio = calcular();
    // Para Social, todos los ejercicios, también los de progresión marcada (él, 2026-12-03: "todos los ejercicios con
    // su porcentaje de mejora", sin gráficas).
    return { ciclo: propio ? propio.ciclo : 'Este ciclo', inicio: inicio,
      lista: avance(inicio, Calendario.sumarDias(hoy, 1), []) };
  }

  return { avance: avance, avanceDeAhora: avanceDeAhora, mejoraGeneral: mejoraGeneral, marcaDe: marcaDe, resumirAvance: resumirAvance, calcular: calcular, inicioCiclo: inicioCiclo, numeroDeCiclo: numeroDeCiclo, DIAS_CICLO: DIAS_CICLO };
})();
