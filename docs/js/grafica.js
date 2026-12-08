// Gráfica de línea en SVG, sin librerías, para la evolución de un ejercicio.
var Grafica = (function () {
  var NS = 'http://www.w3.org/2000/svg';

  function el(nombre, atributos, texto) {
    var n = document.createElementNS(NS, nombre);
    Object.keys(atributos).forEach(function (k) { n.setAttribute(k, atributos[k]); });
    if (texto != null) n.textContent = texto;
    return n;
  }

  function fechaCorta(iso) {
    var p = iso.split('-');
    return p[2] + '/' + p[1] + '/' + p[0].slice(2);
  }

  // puntos: [{ f: 'aaaa-mm-dd', v: número }] ordenados por fecha.
  // opciones: { record: 'max' | 'min' } añade en gris discontinuo cómo va el récord (el mejor hasta cada día) en escalera.
  function dibujar(contenedor, puntos, unidad, opciones) {
    opciones = opciones || {};
    contenedor.innerHTML = '';
    puntos = puntos.filter(function (p) { return p.v > 0; });
    if (puntos.length < 2) {
      contenedor.appendChild(Object.assign(document.createElement('p'), { className: 'vacio', textContent: 'Aún no hay datos suficientes para la gráfica.' }));
      return;
    }
    var ancho = 340, alto = 180, margen = { izq: 36, der: 10, arr: 12, abj: 24 };
    var t0 = Date.parse(puntos[0].f), t1 = Date.parse(puntos[puntos.length - 1].f);
    var valores = puntos.map(function (p) { return p.v; });
    var min = Math.min.apply(null, valores), max = Math.max.apply(null, valores);
    if (max === min) { max += 1; min -= 1; }
    var x = function (f) { return margen.izq + ((Date.parse(f) - t0) / Math.max(1, t1 - t0)) * (ancho - margen.izq - margen.der); };
    var y = function (v) { return margen.arr + (1 - (v - min) / (max - min)) * (alto - margen.arr - margen.abj); };

    var svg = el('svg', { viewBox: '0 0 ' + ancho + ' ' + alto, class: 'grafica', role: 'img' });
    [min, (min + max) / 2, max].forEach(function (v) {
      svg.appendChild(el('line', { x1: margen.izq, x2: ancho - margen.der, y1: y(v), y2: y(v), class: 'guia' }));
      svg.appendChild(el('text', { x: margen.izq - 4, y: y(v) + 4, 'text-anchor': 'end', class: 'eje' }, String(Math.round(v * 10) / 10).replace('.', ',')));
    });
    svg.appendChild(el('text', { x: margen.izq, y: alto - 6, class: 'eje' }, fechaCorta(puntos[0].f)));
    svg.appendChild(el('text', { x: ancho - margen.der, y: alto - 6, 'text-anchor': 'end', class: 'eje' }, fechaCorta(puntos[puntos.length - 1].f)));
    var conRecord = opciones.record === 'max' || opciones.record === 'min';
    if (conRecord) {
      var mejor = null, escalera = [];
      puntos.forEach(function (p) {
        var nuevo = mejor == null || (opciones.record === 'min' ? p.v < mejor : p.v > mejor);
        if (nuevo && mejor != null) escalera.push(x(p.f).toFixed(1) + ',' + y(mejor).toFixed(1));
        if (nuevo) mejor = p.v;
        escalera.push(x(p.f).toFixed(1) + ',' + y(mejor).toFixed(1));
      });
      svg.appendChild(el('polyline', { points: escalera.join(' '), class: 'linea-record' }));
    }
    svg.appendChild(el('polyline', {
      points: puntos.map(function (p) { return x(p.f).toFixed(1) + ',' + y(p.v).toFixed(1); }).join(' '),
      class: 'linea',
    }));
    var ultimo = puntos[puntos.length - 1];
    svg.appendChild(el('circle', { cx: x(ultimo.f), cy: y(ultimo.v), r: 4, class: 'punto' }));
    svg.appendChild(el('title', {}, 'Último: ' + ultimo.v + ' ' + unidad + ' (' + fechaCorta(ultimo.f) + ')'));
    contenedor.appendChild(svg);
    if (conRecord) {
      contenedor.appendChild(Object.assign(document.createElement('p'), {
        className: 'leyenda',
        innerHTML: '<span class="muestra real"></span> Cada día <span class="muestra record"></span> Récord',
      }));
    }
  }

  // Dos líneas sobre las mismas etiquetas (por ejemplo lo estimado y lo realizado de un ciclo).
  // Los huecos se saltan: la línea se corta y sigue en el siguiente valor.
  // marcas: [{ texto, valor }] por columna (o null). Señalan las columnas hechas con otro ejercicio: en vez del
  // peso del otro ejercicio (que sería de otra cosa) la línea pasa por `valor`, lo que cuenta aquí ese día, y
  // el punto sale como una ✕. Sin `valor` la ✕ se queda suelta, sin unir.
  // Un paso de eje que se lee solo (1, 2, 2,5, 5 × 10ⁿ) para unas tres rayas entre lo y hi.
  function pasoRedondo(rango) {
    var bruto = rango / 3;
    var mag = Math.pow(10, Math.floor(Math.log10(bruto)));
    var opciones = [1, 2, 2.5, 5, 10];
    for (var i = 0; i < opciones.length; i++) if (opciones[i] * mag >= bruto) return opciones[i] * mag;
    return 10 * mag;
  }

  function num(v) {
    return String(Math.round(v * 10) / 10).replace('.', ',');
  }

  // Dos líneas sobre las mismas columnas: lo que tocaba (discontinua) y lo hecho (él, 2026-10-06, rehecha):
  // - cada punto de lo hecho en verde si llegó a lo que tocaba y en rojo si no, con la diferencia sombreada;
  // - tocando una columna, un cartelito con lo que tocaba, lo hecho y la diferencia;
  // - eje con números redondos; un día muy por debajo (un cambio, un día malo) no aplasta la gráfica: se queda
  //   pegado abajo con su número;
  // - la columna AMRAP en dorado con "RM", como los días de RM del calendario.
  // Los huecos se saltan: la línea se corta y sigue en el siguiente valor.
  // marcas: [{ texto, valor }] por columna (o null). Señalan las columnas hechas con otro ejercicio: en vez del
  // peso del otro ejercicio (que sería de otra cosa) la línea pasa por `valor`, lo que cuenta aquí ese día, y
  // el punto sale como una ✕. Sin `valor` la ✕ se queda suelta, sin unir. unidad: ' kg' o ' reps'.
  // opciones (los secundarios): { estados: ['bien' | 'medio' | 'mal'] por columna (si no, llegó o no a lo que tocaba),
  //   textos: el cartelito de cada columna, leyenda: el HTML de la leyenda, sueltos: columnas que la línea no une }.
  function comparar(contenedor, etiquetas, estimado, realizado, marcas, unidad, opciones) {
    opciones = opciones || {};
    var estadoDe = function (i, v) { return (opciones.estados && opciones.estados[i]) || (v >= estimado[i] ? 'bien' : 'mal'); };
    contenedor.innerHTML = '';
    marcas = marcas || [];
    unidad = unidad || '';
    // Lo hecho que cuenta en cada columna: con otro ejercicio, lo que vale aquí (o suelto, sin unir).
    var hecho = realizado.map(function (v, i) { return opciones.sueltos && opciones.sueltos[i] ? null : marcas[i] ? (marcas[i].valor != null ? marcas[i].valor : null) : v; });
    var puntoDe = function (i) { return marcas[i] ? (marcas[i].valor != null ? marcas[i].valor : marcas[i].suelto) : realizado[i]; };
    var est = estimado.filter(function (v) { return v > 0; });
    var todos = est.concat(etiquetas.map(function (e, i) { return puntoDe(i); }).filter(function (v) { return v > 0; }));
    // Con un solo dato se pinta su punto: en el primer ciclo de un ejercicio de peso corporal no hay más.
    if (!todos.length) {
      contenedor.appendChild(Object.assign(document.createElement('p'), { className: 'vacio', textContent: 'Aún no hay datos de este ciclo.' }));
      return;
    }
    // El eje se ajusta a lo que tocaba y a lo hecho que no se aleje mucho; lo que cae muy por debajo se queda abajo.
    var suelo = est.length ? Math.min.apply(null, est) * 0.75 : -Infinity;
    var enEje = todos.filter(function (v) { return v >= suelo; });
    var lo = Math.min.apply(null, enEje), hi = Math.max.apply(null, enEje);
    if (hi === lo) { hi += 1; lo -= 1; }
    var paso = pasoRedondo(hi - lo);
    lo = Math.floor(lo / paso) * paso;
    hi = Math.ceil(hi / paso) * paso;
    if (hi === lo) hi = lo + paso;

    var ancho = 340, alto = 200, margen = { izq: 34, der: 12, arr: 14, abj: 30 };
    var x = function (i) { return margen.izq + (etiquetas.length > 1 ? i / (etiquetas.length - 1) : 0.5) * (ancho - margen.izq - margen.der); };
    var y = function (v) { return margen.arr + (1 - (Math.max(lo, v) - lo) / (hi - lo)) * (alto - margen.arr - margen.abj); };
    var abajo = function (v) { return v < lo; };

    var svg = el('svg', { viewBox: '0 0 ' + ancho + ' ' + alto, class: 'grafica ciclo', role: 'img' });
    var caja = document.createElement('div');
    caja.className = 'grafica-caja';

    // La columna AMRAP: una franja dorada detrás de todo.
    var hueco = etiquetas.length > 1 ? (x(1) - x(0)) : 40;
    etiquetas.forEach(function (etiqueta, i) {
      if (etiqueta !== 'AMRAP') return;
      var x0 = x(i) - hueco / 2;
      svg.appendChild(el('rect', { x: x0, y: margen.arr - 6, width: Math.min(hueco, ancho - x0), height: alto - margen.arr - margen.abj + 12, rx: 8, class: 'franja-rm' }));
    });
    for (var t = lo; t <= hi + paso / 1000; t += paso) {
      svg.appendChild(el('line', { x1: margen.izq, x2: ancho - margen.der, y1: y(t), y2: y(t), class: 'guia' }));
      svg.appendChild(el('text', { x: margen.izq - 4, y: y(t) + 4, 'text-anchor': 'end', class: 'eje' }, num(t)));
    }
    etiquetas.forEach(function (etiqueta, i) {
      var rm = etiqueta === 'AMRAP';
      // opciones.ejeX: lo que se escribe debajo de cada columna ('' = nada), cuando son muchas (fechas de Salud).
      if (opciones.ejeX) {
        // La última, pegada al borde derecho para que no se corte.
        var ultima = i === etiquetas.length - 1 && etiquetas.length > 1;
        if (opciones.ejeX[i]) svg.appendChild(el('text', { x: ultima ? ancho - 2 : x(i), y: alto - 8, 'text-anchor': ultima ? 'end' : 'middle', class: 'eje' }, opciones.ejeX[i]));
        return;
      }
      svg.appendChild(el('text', { x: x(i), y: alto - 8, 'text-anchor': 'middle', class: 'eje' + (rm ? ' eje-rm' : '') }, rm ? 'RM' : etiqueta));
    });

    // La diferencia sombreada: una barra de lo que tocaba a lo hecho, verde si llegaste y roja si no.
    etiquetas.forEach(function (e, i) {
      var v = hecho[i];
      if (!(estimado[i] > 0) || !(v > 0)) return;
      var y1 = y(estimado[i]), y2 = y(v);
      svg.appendChild(el('rect', { x: x(i) - 4, y: Math.min(y1, y2), width: 8, height: Math.max(1, Math.abs(y2 - y1)), rx: 4,
        class: 'diferencia ' + estadoDe(i, v) }));
    });

    [['linea2', estimado], ['linea', hecho]].forEach(function (serie) {
      var tramo = [];
      serie[1].forEach(function (v, i) {
        if (v == null || !(v > 0)) {
          if (tramo.length > 1) svg.appendChild(el('polyline', { points: tramo.join(' '), class: serie[0] }));
          tramo = [];
          return;
        }
        tramo.push(x(i).toFixed(1) + ',' + y(v).toFixed(1));
      });
      if (tramo.length > 1) svg.appendChild(el('polyline', { points: tramo.join(' '), class: serie[0] }));
    });
    // Puntos: lo que tocaba pequeños; lo hecho más grandes, verdes o rojos (sin nada que comparar, del color de la línea).
    estimado.forEach(function (v, i) {
      if (v > 0) svg.appendChild(el('circle', { cx: x(i), cy: y(v), r: 3, class: 'punto2' }));
    });
    var hayCambios = false;
    etiquetas.forEach(function (e, i) {
      var v = puntoDe(i);
      if (!(v > 0)) return;
      var cx = x(i), cy = y(v);
      var clase = opciones.estados && opciones.estados[i] ? ' ' + opciones.estados[i] : estimado[i] > 0 ? ' ' + estadoDe(i, v) : '';
      if (marcas[i]) {
        // Las columnas cambiadas: una ✕ sobre la línea, en el valor que cuenta aquí.
        hayCambios = true;
        var r = 5;
        var aspa = el('g', { class: 'punto-cambio' + clase });
        aspa.appendChild(el('line', { x1: cx - r, y1: cy - r, x2: cx + r, y2: cy + r }));
        aspa.appendChild(el('line', { x1: cx - r, y1: cy + r, x2: cx + r, y2: cy - r }));
        svg.appendChild(aspa);
      } else {
        svg.appendChild(el('circle', { cx: cx, cy: cy, r: 4.5, class: 'punto' + clase }));
      }
      // Muy por debajo del eje: pegado abajo, con su número para que no engañe.
      if (abajo(v)) svg.appendChild(el('text', { x: cx + 8, y: cy + 4, 'text-anchor': 'start', class: 'eje valor-fuera' }, '↓ ' + num(v)));
    });

    // Tocar (o pasar por encima de) una columna: el cartelito con lo que tocaba y lo hecho.
    var pista = document.createElement('div');
    pista.className = 'pista pista-ciclo';
    pista.hidden = true;
    var guia = el('line', { x1: 0, x2: 0, y1: margen.arr, y2: alto - margen.abj, class: 'guia-activa', visibility: 'hidden' });
    svg.appendChild(guia);
    function textoColumna(i) {
      if (opciones.textos && opciones.textos[i]) return opciones.textos[i];
      var col = etiquetas[i] === 'AMRAP' ? 'RM' : 'Col ' + etiquetas[i];
      var v = puntoDe(i);
      var partes = [col];
      var m = marcas[i];
      if (m) {
        // Hecho con otro ejercicio: lo del otro y lo que cuenta aquí, en dos líneas cortas.
        partes.push(m.con + ' ' + (m.suelto != null ? num(m.suelto) : '?') + (m.toco != null ? ' de ' + num(m.toco) : '') + unidad);
        if (m.valor != null && estimado[i] > 0) {
          return partes.join(' · ') + '\nAquí cuenta ' + num(m.valor) + ' de ' + num(estimado[i]) + unidad +
            ' (' + (m.valor >= estimado[i] ? '+' : '−') + num(Math.abs(m.valor - estimado[i])) + ')';
        }
        return partes.join(' · ');
      }
      if (estimado[i] > 0) partes.push('tocaba ' + num(estimado[i]) + unidad);
      if (v > 0) partes.push('hiciste ' + num(v) + unidad + (estimado[i] > 0 ? ' (' + (v >= estimado[i] ? '+' : '−') + num(Math.abs(v - estimado[i])) + ')' : ''));
      else partes.push('sin hacer');
      return partes.join(' · ');
    }
    function mostrar(i) {
      guia.setAttribute('x1', x(i));
      guia.setAttribute('x2', x(i));
      guia.setAttribute('visibility', 'visible');
      pista.textContent = textoColumna(i);
      pista.hidden = false;
      var rc = caja.getBoundingClientRect();
      var escala = rc.width / ancho;
      var izq = x(i) * escala - pista.offsetWidth / 2;
      pista.style.left = Math.max(2, Math.min(rc.width - pista.offsetWidth - 2, izq)) + 'px';
      // Encima del punto más alto de esa columna, sin subirse al título.
      var arriba = Math.min(estimado[i] > 0 ? y(estimado[i]) : alto, puntoDe(i) > 0 ? y(puntoDe(i)) : alto);
      pista.style.top = Math.max(pista.offsetHeight + 4, Math.min(arriba, alto - margen.abj) * escala) + 'px';
    }
    // Con el dedo (eventos táctiles, que siguen llegando aunque el móvil desplace algo): sale al tocar, se queda
    // mientras se mantiene y se quita al soltar. Si el dedo se va de lado más de 24 px enseguida es que se está
    // pasando a otro ejercicio: se quita y el carrusel se desplaza como siempre (él, 2026-10-06: "no me deja
    // arrastrar"). Si se mantiene quieto un momento (MANTENER) y luego se desliza, el cartelito sigue al dedo de
    // columna en columna y el carrusel no se mueve (él, 2026-11-07: "para ver los resultados de otros días").
    // Con ratón, al pasar por encima.
    function esconder() { pista.hidden = true; guia.setAttribute('visibility', 'hidden'); }
    function columnaEn(clientX) {
      var r = svg.getBoundingClientRect();
      var sx = (clientX - r.left) / r.width * ancho;
      var i = etiquetas.length > 1 ? Math.round((sx - margen.izq) / (x(1) - x(0))) : 0;
      return Math.max(0, Math.min(etiquetas.length - 1, i));
    }
    var MANTENER = 250;
    var x0 = null, y0 = 0, agarrado = false, reloj = null;
    function soltar() {
      clearTimeout(reloj);
      x0 = null;
      agarrado = false;
      esconder();
    }
    svg.addEventListener('touchstart', function (ev) {
      if (ev.touches.length !== 1) { soltar(); return; }
      x0 = ev.touches[0].clientX;
      y0 = ev.touches[0].clientY;
      agarrado = false;
      mostrar(columnaEn(x0));
      clearTimeout(reloj);
      reloj = setTimeout(function () { if (x0 != null) agarrado = true; }, MANTENER);
    }, { passive: true });
    // No pasivo: una vez agarrado, preventDefault para que el carrusel no se lleve el dedo.
    svg.addEventListener('touchmove', function (ev) {
      if (x0 == null) return;
      var t = ev.touches[0];
      if (agarrado) {
        if (ev.cancelable) ev.preventDefault();
        mostrar(columnaEn(t.clientX));
        return;
      }
      // Antes de agarrar: moverse de lado o de arriba abajo es desplazar (carrusel o página).
      if (Math.abs(t.clientX - x0) > 24 || Math.abs(t.clientY - y0) > 16) soltar();
    }, { passive: false });
    ['touchend', 'touchcancel'].forEach(function (n) {
      svg.addEventListener(n, soltar);
    });
    svg.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });
    svg.addEventListener('pointermove', function (ev) { if (ev.pointerType === 'mouse') mostrar(columnaEn(ev.clientX)); });
    svg.addEventListener('pointerleave', function (ev) { if (ev.pointerType === 'mouse') esconder(); });

    caja.appendChild(svg);
    caja.appendChild(pista);
    contenedor.appendChild(caja);
    contenedor.appendChild(Object.assign(document.createElement('p'), {
      className: 'leyenda',
      innerHTML: opciones.leyenda || '<span class="muestra estimado"></span> Tocaba <span class="muestra real"></span> Hecho' +
        ' <span class="muestra-punto bien"></span> Llegaste <span class="muestra-punto mal"></span> Corto' +
        (hayCambios ? ' <span class="muestra cambio">✕</span> Cambiado' : ''),
    }));
  }

  // Evolución de un ejercicio sesión a sesión (Historial, él, 2026-12-03: "bien hecha como la del ciclo, un punto en
  // cada vértice, interactiva y fácil de ver").
  // puntos: [{ f: 'aaaa-mm-dd', v, texto }] por fecha; texto = el cartelito al tocar (puede llevar \n).
  // opciones: { unidad: ' kg', record: 'max' | 'min' (la escalera gris del mejor hasta ese día; 'min' = menos es mejor),
  //   fondo: 'texto de la leyenda' } — con p.fondo en cada punto, una segunda línea suave detrás (el 1RM detrás del
  //   peso real, él 2026-12-03); entonces sin escalera, para no liar.
  // Cada punto: dorado si es récord, verde si mejora la sesión anterior, rojo si empeora, gris si igual.
  // Tocar (o arrastrar el dedo de lado) elige la sesión más cercana; arrastrar de arriba abajo desplaza la página.
  function evolucion(contenedor, puntos, opciones) {
    opciones = opciones || {};
    contenedor.innerHTML = '';
    puntos = puntos.filter(function (p) { return p.v > 0; });
    if (puntos.length < 2) {
      contenedor.appendChild(Object.assign(document.createElement('p'), { className: 'vacio', textContent: 'Aún no hay datos suficientes para la gráfica.' }));
      return;
    }
    var menos = opciones.record === 'min';
    var unidad = opciones.unidad || '';
    var conFondo = !!opciones.fondo && puntos.some(function (p) { return p.fondo > 0; });
    var valores = puntos.map(function (p) { return p.v; }).concat(conFondo ? puntos.map(function (p) { return p.fondo; }).filter(function (v) { return v > 0; }) : []);
    var lo = Math.min.apply(null, valores), hi = Math.max.apply(null, valores);
    if (hi === lo) { hi += 1; lo = Math.max(0, lo - 1); }
    var paso = pasoRedondo(hi - lo);
    lo = Math.floor(lo / paso) * paso;
    hi = Math.ceil(hi / paso) * paso;
    if (hi === lo) hi = lo + paso;

    var ancho = 340, alto = 210, margen = { izq: 36, der: 12, arr: 16, abj: 26 };
    var t0 = Date.parse(puntos[0].f), t1 = Date.parse(puntos[puntos.length - 1].f);
    var xs = puntos.map(function (p) { return margen.izq + ((Date.parse(p.f) - t0) / Math.max(1, t1 - t0)) * (ancho - margen.izq - margen.der); });
    var y = function (v) { return margen.arr + (1 - (v - lo) / (hi - lo)) * (alto - margen.arr - margen.abj); };
    var base = alto - margen.abj;

    var svg = el('svg', { viewBox: '0 0 ' + ancho + ' ' + alto, class: 'grafica evolucion', role: 'img' });
    var caja = document.createElement('div');
    caja.className = 'grafica-caja';

    for (var t = lo; t <= hi + paso / 1000; t += paso) {
      svg.appendChild(el('line', { x1: margen.izq, x2: ancho - margen.der, y1: y(t), y2: y(t), class: 'guia' }));
      svg.appendChild(el('text', { x: margen.izq - 4, y: y(t) + 4, 'text-anchor': 'end', class: 'eje' }, num(t)));
    }
    // Fechas debajo: la primera, la del medio y la última.
    [[0, 'start'], [Math.floor((puntos.length - 1) / 2), 'middle'], [puntos.length - 1, 'end']].forEach(function (par, k, todas) {
      if (k === 1 && (par[0] === 0 || par[0] === puntos.length - 1)) return;
      svg.appendChild(el('text', { x: k === 0 ? margen.izq : k === 2 ? ancho - margen.der : xs[par[0]], y: alto - 6, 'text-anchor': par[1], class: 'eje' }, fechaCorta(puntos[par[0]].f)));
    });

    var linea = puntos.map(function (p, i) { return xs[i].toFixed(1) + ',' + y(p.v).toFixed(1); });
    // De fondo (el 1RM): su área y su línea, suaves; si no, el área es la de la línea principal.
    var deFondo = conFondo ? puntos.map(function (p, i) { return p.fondo > 0 ? xs[i].toFixed(1) + ',' + y(p.fondo).toFixed(1) : null; }).filter(Boolean) : null;
    var bajoArea = deFondo || linea;
    svg.appendChild(el('polygon', { points: bajoArea[0].split(',')[0] + ',' + base + ' ' + bajoArea.join(' ') + ' ' + bajoArea[bajoArea.length - 1].split(',')[0] + ',' + base, class: 'area-evolucion' }));
    if (deFondo) svg.appendChild(el('polyline', { points: deFondo.join(' '), class: 'linea-fondo' }));
    // Cómo va el récord: el mejor hasta cada día, en escalera.
    if (opciones.record && !conFondo) {
      var mejorE = null, escalera = [];
      puntos.forEach(function (p, i) {
        var nuevo = mejorE == null || (menos ? p.v < mejorE : p.v > mejorE);
        if (nuevo && mejorE != null) escalera.push(xs[i].toFixed(1) + ',' + y(mejorE).toFixed(1));
        if (nuevo) mejorE = p.v;
        escalera.push(xs[i].toFixed(1) + ',' + y(mejorE).toFixed(1));
      });
      svg.appendChild(el('polyline', { points: escalera.join(' '), class: 'linea-record' }));
    }
    svg.appendChild(el('polyline', { points: linea.join(' '), class: 'linea' }));

    // Un punto en cada sesión, del color de cómo fue frente a la anterior.
    var mejor = null;
    var estados = puntos.map(function (p, i) {
      var record = i > 0 && (menos ? p.v < mejor : p.v > mejor);
      mejor = mejor == null ? p.v : menos ? Math.min(mejor, p.v) : Math.max(mejor, p.v);
      if (i === 0) return 'igual';
      if (record) return 'record';
      var antes = puntos[i - 1].v;
      var mejora = menos ? p.v < antes : p.v > antes;
      var empeora = menos ? p.v > antes : p.v < antes;
      return mejora ? 'bien' : empeora ? 'mal' : 'igual';
    });
    var radio = puntos.length > 80 ? 2.5 : puntos.length > 40 ? 3 : 4;
    puntos.forEach(function (p, i) {
      svg.appendChild(el('circle', { cx: xs[i], cy: y(p.v), r: radio, class: 'punto ' + estados[i] }));
    });

    var guia = el('line', { x1: 0, x2: 0, y1: margen.arr, y2: base, class: 'guia-activa', visibility: 'hidden' });
    var activo = el('circle', { cx: 0, cy: 0, r: 7, class: 'punto-activo', visibility: 'hidden' });
    svg.appendChild(guia);
    svg.appendChild(activo);
    var pista = document.createElement('div');
    pista.className = 'pista pista-ciclo';
    pista.hidden = true;

    var ESTADO = { record: ' · récord', bien: ' · mejor que la anterior', mal: ' · peor que la anterior', igual: '' };
    function mostrar(i) {
      var p = puntos[i];
      guia.setAttribute('x1', xs[i]);
      guia.setAttribute('x2', xs[i]);
      guia.setAttribute('visibility', 'visible');
      activo.setAttribute('cx', xs[i]);
      activo.setAttribute('cy', y(p.v));
      activo.setAttribute('class', 'punto-activo ' + estados[i]);
      activo.setAttribute('visibility', 'visible');
      pista.textContent = p.texto || (fechaCorta(p.f) + ' · ' + num(p.v) + unidad + ESTADO[estados[i]]);
      pista.hidden = false;
      var rc = caja.getBoundingClientRect();
      var escala = rc.width / ancho;
      var izq = xs[i] * escala - pista.offsetWidth / 2;
      pista.style.left = Math.max(2, Math.min(rc.width - pista.offsetWidth - 2, izq)) + 'px';
      pista.style.top = Math.max(pista.offsetHeight + 4, (y(p.v) - 8) * escala) + 'px';
    }
    function esconder() {
      pista.hidden = true;
      guia.setAttribute('visibility', 'hidden');
      activo.setAttribute('visibility', 'hidden');
    }
    function puntoEn(clientX) {
      var r = svg.getBoundingClientRect();
      var sx = (clientX - r.left) / r.width * ancho;
      var cerca = 0;
      xs.forEach(function (x, i) { if (Math.abs(x - sx) < Math.abs(xs[cerca] - sx)) cerca = i; });
      return cerca;
    }
    var x0 = null, y0 = 0, deLado = false;
    svg.addEventListener('touchstart', function (ev) {
      if (ev.touches.length !== 1) { x0 = null; esconder(); return; }
      x0 = ev.touches[0].clientX;
      y0 = ev.touches[0].clientY;
      deLado = false;
      mostrar(puntoEn(x0));
    }, { passive: true });
    // No pasivo: con el dedo de lado, la página no se mueve y el cartelito sigue al dedo.
    svg.addEventListener('touchmove', function (ev) {
      if (x0 == null) return;
      var tq = ev.touches[0];
      var dx = Math.abs(tq.clientX - x0), dy = Math.abs(tq.clientY - y0);
      if (!deLado && dy > 12 && dy > dx) { x0 = null; esconder(); return; }
      if (dx > 4) deLado = true;
      if (deLado) {
        if (ev.cancelable) ev.preventDefault();
        mostrar(puntoEn(tq.clientX));
      }
    }, { passive: false });
    // Al soltar se queda a la vista la sesión elegida (se lee mejor); se quita tocando fuera.
    ['touchend', 'touchcancel'].forEach(function (n) { svg.addEventListener(n, function () { x0 = null; }); });
    document.addEventListener('touchstart', function fuera(ev) {
      if (!svg.isConnected) { document.removeEventListener('touchstart', fuera); return; }
      if (!svg.contains(ev.target)) esconder();
    }, { passive: true });
    svg.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });
    svg.addEventListener('pointermove', function (ev) { if (ev.pointerType === 'mouse') mostrar(puntoEn(ev.clientX)); });
    svg.addEventListener('pointerleave', function (ev) { if (ev.pointerType === 'mouse') esconder(); });

    caja.appendChild(svg);
    caja.appendChild(pista);
    contenedor.appendChild(caja);
    contenedor.appendChild(Object.assign(document.createElement('p'), {
      className: 'leyenda',
      innerHTML: '<span class="muestra-punto record"></span> Récord <span class="muestra-punto bien"></span> Mejor' +
        ' <span class="muestra-punto mal"></span> Peor' + (conFondo ? ' <span class="muestra fondo"></span> ' + opciones.fondo
          : opciones.record ? ' <span class="muestra record"></span> Tu mejor marca' : ''),
    }));
  }

  function miles(n) {
    return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  // Anillo de progreso (pasos de hoy frente al objetivo): el número en medio, "de <objetivo>" y el porcentaje.
  function anillo(valor, objetivo) {
    var r = 64, grosor = 16, lado = 2 * (r + grosor / 2) + 4, c = lado / 2;
    var parte = objetivo > 0 ? Math.min(1, valor / objetivo) : 0;
    var vuelta = 2 * Math.PI * r;
    var svg = el('svg', { viewBox: '0 0 ' + lado + ' ' + lado, class: 'anillo', role: 'img' });
    svg.appendChild(el('circle', { cx: c, cy: c, r: r, class: 'anillo-fondo', 'stroke-width': grosor }));
    if (parte > 0) {
      svg.appendChild(el('circle', {
        cx: c, cy: c, r: r, class: 'anillo-valor', 'stroke-width': grosor,
        'stroke-dasharray': (vuelta * parte).toFixed(1) + ' ' + vuelta.toFixed(1),
        transform: 'rotate(-90 ' + c + ' ' + c + ')',
      }));
    }
    svg.appendChild(el('text', { x: c, y: c - 2, 'text-anchor': 'middle', class: 'anillo-numero' }, miles(valor)));
    svg.appendChild(el('text', { x: c, y: c + 20, 'text-anchor': 'middle', class: 'anillo-de' }, 'de ' + miles(objetivo)));
    var porcentaje = objetivo > 0 ? (valor / objetivo * 100).toFixed(2).replace('.', ',') + '%' : '';
    svg.appendChild(el('text', { x: c, y: c + 42, 'text-anchor': 'middle', class: 'anillo-porcentaje' }, porcentaje));
    return svg;
  }

  // Anillo de las calorías de Inicio, como el de los pasos (él, 2026-11-08: "un círculo en vez de barras", sin el
  // reposo y con "un máximo diario al que llegar, el mismo que se quema con los pasos"). El aro se llena hacia el
  // objetivo con lo quemado moviéndote, partido en andar (naranja) y gym (rosa); en el centro lo quemado, "de N" y
  // el porcentaje. partes: [andando, entrenando]. objetivo: kcal (null sin peso: el aro va entero, sin %).
  function anilloKcal(partes, objetivo) {
    var r = 64, grosor = 16, lado = 2 * (r + grosor / 2) + 4, c = lado / 2;
    var quemado = partes.reduce(function (t, p) { return t + Math.max(0, p || 0); }, 0);
    var vuelta = 2 * Math.PI * r;
    var lleno = objetivo > 0 ? Math.min(1, quemado / objetivo) : (quemado > 0 ? 1 : 0);
    var svg = el('svg', { viewBox: '0 0 ' + lado + ' ' + lado, class: 'anillo anillo-kcal', role: 'img',
      'aria-label': miles(quemado) + ' kcal quemadas' + (objetivo > 0 ? ' de ' + miles(objetivo) : '') });
    svg.appendChild(el('circle', { cx: c, cy: c, r: r, class: 'anillo-kcal-fondo', 'stroke-width': grosor }));
    var desde = 0;
    [['var(--kcal)', partes[0]], ['var(--entreno-kcal)', partes[1]]].forEach(function (p) {
      var parte = quemado > 0 ? lleno * Math.max(0, p[1] || 0) / quemado : 0;
      if (parte <= 0) return;
      svg.appendChild(el('circle', { cx: c, cy: c, r: r, class: 'anillo-kcal-parte', 'stroke-width': grosor, style: 'stroke:' + p[0],
        'stroke-dasharray': (vuelta * parte).toFixed(1) + ' ' + vuelta.toFixed(1),
        transform: 'rotate(' + (-90 + 360 * desde).toFixed(2) + ' ' + c + ' ' + c + ')' }));
      desde += parte;
    });
    svg.appendChild(el('text', { x: c, y: c - 2, 'text-anchor': 'middle', class: 'anillo-numero' }, miles(quemado)));
    if (objetivo > 0) {
      svg.appendChild(el('text', { x: c, y: c + 20, 'text-anchor': 'middle', class: 'anillo-de' }, 'de ' + miles(objetivo)));
      svg.appendChild(el('text', { x: c, y: c + 42, 'text-anchor': 'middle', class: 'anillo-porcentaje kcal' },
        (quemado / objetivo * 100).toFixed(2).replace('.', ',') + '%'));
    } else {
      svg.appendChild(el('text', { x: c, y: c + 20, 'text-anchor': 'middle', class: 'anillo-de' }, 'kcal'));
    }
    return svg;
  }

  // Fuego de las calorías (Inicio): un dibujo; el número va debajo, fuera del svg. animo: 'feliz' (por defecto),
  // 'normal', 'preocupado' o 'triste', según vaya la semana (Pasos.animoSemana).
  var TITULO_FUEGO = { feliz: 'contento', normal: 'tranquilo', preocupado: 'preocupado', triste: 'triste' };
  function fuego(animo) {
    animo = TITULO_FUEGO[animo] ? animo : 'feliz';
    var svg = el('svg', { viewBox: '0 0 100 124', class: 'fuego ' + animo, role: 'img' });
    svg.appendChild(el('title', {}, 'Calorías · fuego ' + TITULO_FUEGO[animo]));
    svg.appendChild(el('path', {
      class: 'fuego-llama',
      d: 'M48 6 C58 18, 64 32, 66 46 C70 36, 76 30, 80 38 C90 56, 94 74, 90 88' +
         ' C84 108, 68 120, 50 120 C32 120, 16 108, 10 88 C6 72, 10 52, 20 40' +
         ' C22 33, 27 29, 29 36 C31 44, 33 48, 36 44 C34 30, 38 14, 48 6 Z',
    }));
    svg.appendChild(el('path', {
      class: 'fuego-centro',
      d: 'M47 30 C56 44, 58 56, 56 66 C62 58, 68 60, 70 68 C76 80, 74 96, 64 105' +
         ' C56 112, 40 112, 32 105 C22 96, 21 76, 28 64 C31 58, 35 58, 37 63' +
         ' C37 48, 40 37, 47 30 Z',
    }));
    svg.appendChild(el('path', {
      class: 'fuego-brillo',
      d: 'M56 66 C62 58, 68 60, 70 68 C75 79, 74 93, 67 102 C71 88, 69 75, 63 69 C60 66, 58 65, 56 66 Z',
    }));
    var apagado = animo === 'preocupado' || animo === 'triste';
    [[38, 84], [62, 84]].forEach(function (o) {
      svg.appendChild(el('ellipse', { cx: o[0], cy: o[1] + (apagado ? 1 : 0), rx: 8, ry: apagado ? 8.5 : 10, class: 'fuego-ojo' }));
      svg.appendChild(el('circle', { cx: o[0] - 3, cy: o[1] - 4, r: 3, class: 'fuego-luz' }));
      svg.appendChild(el('circle', { cx: o[0] + 2.5, cy: o[1] + 4, r: 1.6, class: 'fuego-luz' }));
    });
    // Cejas caídas hacia fuera cuando se preocupa o se pone triste.
    if (apagado) {
      var caida = animo === 'triste' ? 7 : 4;
      svg.appendChild(el('path', { class: 'fuego-linea', d: 'M30 ' + (70 - caida / 2) + ' L44 ' + (70 - caida - 2) }));
      svg.appendChild(el('path', { class: 'fuego-linea', d: 'M70 ' + (70 - caida / 2) + ' L56 ' + (70 - caida - 2) }));
    }
    if (!apagado) {
      [26, 74].forEach(function (x) {
        svg.appendChild(el('ellipse', { cx: x, cy: 96, rx: 7, ry: 4.5, class: 'fuego-color' }));
      });
    }
    if (animo === 'feliz') {
      svg.appendChild(el('path', { class: 'fuego-boca', d: 'M42 96 C46 109, 54 109, 58 96 C54 99, 46 99, 42 96 Z' }));
      svg.appendChild(el('ellipse', { cx: 50, cy: 104, rx: 4, ry: 2.8, class: 'fuego-lengua' }));
    } else if (animo === 'normal') {
      svg.appendChild(el('path', { class: 'fuego-linea', d: 'M43 99 Q50 104 57 99' }));
    } else if (animo === 'preocupado') {
      svg.appendChild(el('path', { class: 'fuego-linea', d: 'M43 102 Q46.5 99.5 50 102 Q53.5 104.5 57 102' }));
    } else {
      svg.appendChild(el('path', { class: 'fuego-linea', d: 'M42 105 Q50 96 58 105' }));
      svg.appendChild(el('path', { class: 'fuego-lagrima', d: 'M63 94 C63 94, 58 101, 58 104 A5 5 0 0 0 68 104 C68 101, 63 94, 63 94 Z' }));
    }
    return svg;
  }

  // Un tope redondo para el eje (350 → 400, 1.240 → 1.500): las rayas caen en números que se leen solos.
  function topeRedondo(max) {
    var mag = Math.pow(10, Math.floor(Math.log10(max)));
    var pasos = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
    for (var i = 0; i < pasos.length; i++) if (pasos[i] * mag >= max) return pasos[i] * mag;
    return 10 * mag;
  }

  // Una barra con las esquinas de arriba redondas y la base recta, pegada al eje.
  function caminoBarra(x, arriba, w, base, r) {
    r = Math.max(0, Math.min(r, w / 2, base - arriba));
    return 'M' + x.toFixed(1) + ',' + base.toFixed(1) + ' V' + (arriba + r).toFixed(1) +
      ' Q' + x.toFixed(1) + ',' + arriba.toFixed(1) + ' ' + (x + r).toFixed(1) + ',' + arriba.toFixed(1) +
      ' H' + (x + w - r).toFixed(1) + ' Q' + (x + w).toFixed(1) + ',' + arriba.toFixed(1) + ' ' + (x + w).toFixed(1) + ',' + (arriba + r).toFixed(1) +
      ' V' + base.toFixed(1) + ' Z';
  }

  // Barras: [{ etiqueta, v, titulo }]. opciones: { clase, objetivo (línea discontinua), valores (número encima),
  // media (línea de la media de los días con algo, con su número) }.
  // Con muchas barras solo se escriben unas pocas etiquetas para que no se pisen.
  function barras(contenedor, lista, opciones) {
    opciones = opciones || {};
    contenedor.innerHTML = '';
    if (!lista.some(function (b) { return b.v > 0; })) {
      contenedor.appendChild(Object.assign(document.createElement('p'), { className: 'vacio', textContent: 'Aún no hay datos.' }));
      return;
    }
    var ancho = 340, alto = opciones.valores ? 180 : 170, margen = { izq: 38, der: 6, arr: opciones.valores ? 18 : 12, abj: 22 };
    var max = topeRedondo(Math.max(opciones.objetivo || 0, Math.max.apply(null, lista.map(function (b) { return b.v || 0; }))));
    var hueco = (ancho - margen.izq - margen.der) / lista.length;
    var y = function (v) { return margen.arr + (1 - v / max) * (alto - margen.arr - margen.abj); };
    var svg = el('svg', { viewBox: '0 0 ' + ancho + ' ' + alto, class: 'grafica barras ' + (opciones.clase || ''), role: 'img' });
    // La caja lleva el svg y el cartelito que sale al tocar una barra.
    var caja = document.createElement('div');
    caja.className = 'grafica-caja';
    var pista = document.createElement('div');
    pista.className = 'pista';
    pista.hidden = true;
    var marcada = null;
    function esconder() {
      pista.hidden = true;
      if (marcada) marcada.classList.remove('activa');
      marcada = null;
    }
    // El cartelito se pone encima de la barra, sin salirse por los lados.
    function mostrarPista(barra, texto) {
      if (marcada && marcada !== barra) marcada.classList.remove('activa');
      marcada = barra;
      barra.classList.add('activa');
      pista.textContent = texto;
      pista.hidden = false;
      var rc = caja.getBoundingClientRect(), rb = barra.getBoundingClientRect();
      var izq = rb.left - rc.left + rb.width / 2 - pista.offsetWidth / 2;
      pista.style.left = Math.max(2, Math.min(rc.width - pista.offsetWidth - 2, izq)) + 'px';
      pista.style.top = Math.max(22, rb.top - rc.top) + 'px';
    }
    [0, max / 2, max].forEach(function (v) {
      svg.appendChild(el('line', { x1: margen.izq, x2: ancho - margen.der, y1: y(v), y2: y(v), class: 'guia' }));
      svg.appendChild(el('text', { x: margen.izq - 4, y: y(v) + 4, 'text-anchor': 'end', class: 'eje' }, v >= 10000 ? miles(v / 1000) + 'k' : miles(v)));
    });
    var cada = Math.ceil(lista.length / 8);
    var barrasDibujadas = [];
    lista.forEach(function (b, i) {
      var x = margen.izq + i * hueco;
      var v = b.v || 0;
      var llega = opciones.objetivo ? v >= opciones.objetivo : true;
      var w = hueco * 0.72;
      var x1 = x + (hueco - w) / 2, r = Math.min(4, w * 0.35);
      var barra;
      if (b.partes) {
        // Apilada (calorías: [andando, entrenando] o [en reposo, andando, entrenando], de abajo arriba): la de más
        // arriba lleva las esquinas redondas.
        var clases = b.partes.length > 2 ? ['barra parte-reposo', 'barra', 'barra parte-2'] : ['barra', 'barra parte-2'];
        var ultimaParte = -1;
        b.partes.forEach(function (p, k) { if (p > 0) ultimaParte = k; });
        barra = el('g', { class: 'barra-apilada' });
        var acumulado = 0;
        b.partes.forEach(function (p, k) {
          if (!(p > 0)) return;
          barra.appendChild(el('path', { d: caminoBarra(x1, y(acumulado + p), w, y(acumulado), k === ultimaParte ? r : 0), class: clases[k] }));
          acumulado += p;
        });
      } else {
        barra = el('path', { d: caminoBarra(x1, y(v), w, y(0), r), class: 'barra' + (llega ? '' : ' corta') });
      }
      svg.appendChild(barra);
      barrasDibujadas.push({ barra: barra, texto: b.titulo || (b.etiqueta + ': ' + miles(v)) });
      if (opciones.valores && v > 0) {
        svg.appendChild(el('text', { x: x + hueco / 2, y: y(v) - 4, 'text-anchor': 'middle', class: 'eje valor' }, miles(v)));
      }
      if ((lista.length - 1 - i) % cada === 0) {
        // Con muchas barras, la última etiqueta se pega al borde para que no se corte.
        var ultima = cada > 1 && i === lista.length - 1;
        svg.appendChild(el('text', { x: ultima ? ancho - 1 : x + hueco / 2, y: alto - 6, 'text-anchor': ultima ? 'end' : 'middle', class: 'eje' }, b.etiqueta));
      }
    });
    if (opciones.objetivo) {
      svg.appendChild(el('line', { x1: margen.izq, x2: ancho - margen.der, y1: y(opciones.objetivo), y2: y(opciones.objetivo), class: 'objetivo' }));
    }
    // La media de los días con algo: una raya fina y su número a la derecha, por encima de las barras.
    var conAlgo = lista.filter(function (b) { return b.v > 0; });
    if (opciones.media && conAlgo.length > 1) {
      var media = conAlgo.reduce(function (t, b) { return t + b.v; }, 0) / conAlgo.length;
      svg.appendChild(el('line', { x1: margen.izq, x2: ancho - margen.der, y1: y(media), y2: y(media), class: 'media' }));
      svg.appendChild(el('text', { x: ancho - margen.der, y: y(media) - 4, 'text-anchor': 'end', class: 'eje media-texto' }, 'media ' + miles(media)));
    }
    // Con el dedo, como en las gráficas del ciclo (él, 2026-10-09): sale al tocar, sigue al dedo de barra en barra
    // mientras se mantiene y se quita al soltar. Si el dedo se va hacia arriba o abajo es que se desplaza la
    // página: se quita. Con ratón, al pasar por encima.
    function barraEn(clientX) {
      var r = svg.getBoundingClientRect();
      var i = Math.floor(((clientX - r.left) / r.width * ancho - margen.izq) / hueco);
      return barrasDibujadas[Math.max(0, Math.min(barrasDibujadas.length - 1, i))];
    }
    function mostrarEn(clientX) {
      var b = barraEn(clientX);
      if (b) mostrarPista(b.barra, b.texto);
    }
    var inicio = null;
    svg.addEventListener('touchstart', function (ev) {
      if (ev.touches.length !== 1) return;
      inicio = { x: ev.touches[0].clientX, y: ev.touches[0].clientY };
      mostrarEn(inicio.x);
    }, { passive: true });
    svg.addEventListener('touchmove', function (ev) {
      if (!inicio) return;
      var t = ev.touches[0];
      if (Math.abs(t.clientY - inicio.y) > 16 && Math.abs(t.clientY - inicio.y) > Math.abs(t.clientX - inicio.x)) {
        inicio = null;
        esconder();
        return;
      }
      mostrarEn(t.clientX);
    }, { passive: true });
    ['touchend', 'touchcancel'].forEach(function (n) {
      svg.addEventListener(n, function () { inicio = null; esconder(); });
    });
    svg.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });
    svg.addEventListener('pointermove', function (ev) { if (ev.pointerType === 'mouse') mostrarEn(ev.clientX); });
    svg.addEventListener('pointerleave', function (ev) { if (ev.pointerType === 'mouse') esconder(); });
    caja.appendChild(svg);
    caja.appendChild(pista);
    contenedor.appendChild(caja);
  }

  // El desglose de las calorías de un día para el cartelito: " (1.300 en reposo + 150 andando + 200 entrenando)".
  function textoPartes(reposo, andando, entrenando) {
    var p = [];
    if (reposo > 0) p.push(miles(reposo) + ' en reposo');
    if (andando > 0) p.push(miles(andando) + ' andando');
    if (entrenando > 0) p.push(miles(entrenando) + ' entrenando');
    return p.length > 1 ? ' (' + p.join(' + ') + ')' : '';
  }

  // Curva suave como la del peso de Zepp Life (él, 2026-11-08): sin ejes ni rejilla, puntos en cada pesaje, la zona
  // de debajo con un degradado y el punto elegido más grande con un triangulito debajo. Tocar cerca de un punto lo
  // elige y llama a alElegir(i) (la tarjeta cambia el número grande). Debajo, la primera y la última fecha.
  // puntos: [{ fecha, valor }] en orden. opciones: { elegido (índice, por defecto el último), alElegir }.
  var curvas = 0;
  function curva(contenedor, puntos, opciones) {
    opciones = opciones || {};
    var ancho = 340, alto = 150, izq = 14, der = 14, arr = 18, abj = 34;
    var vals = puntos.map(function (p) { return p.valor; });
    var min = Math.min.apply(null, vals), max = Math.max.apply(null, vals);
    // Con poca variación la curva no se dispara: como mínimo un 2 % del valor de margen.
    var hueco = Math.max((max - min) * 0.35, Math.abs(max) * 0.02, 0.1);
    min -= hueco; max += hueco;
    var n = puntos.length;
    var X = function (i) { return n === 1 ? ancho / 2 : izq + i * (ancho - izq - der) / (n - 1); };
    var Y = function (v) { return arr + (1 - (v - min) / (max - min)) * (alto - arr - abj); };
    var xs = puntos.map(function (p, i) { return X(i); });
    var ys = puntos.map(function (p) { return Y(p.valor); });
    var id = 'curva-' + (++curvas);
    var svg = el('svg', { viewBox: '0 0 ' + ancho + ' ' + alto, class: 'grafica curva', role: 'img' });
    var defs = el('defs', {});
    var deg = el('linearGradient', { id: id, x1: 0, y1: 0, x2: 0, y2: 1 });
    deg.appendChild(el('stop', { offset: '0', class: 'curva-degradado-arriba' }));
    deg.appendChild(el('stop', { offset: '1', class: 'curva-degradado-abajo' }));
    defs.appendChild(deg);
    svg.appendChild(defs);
    var base = alto - abj;
    var camino = caminoSuave(xs, ys);
    if (n > 1) {
      svg.appendChild(el('path', { d: camino + ' L' + xs[n - 1].toFixed(1) + ',' + base + ' L' + xs[0].toFixed(1) + ',' + base + ' Z', fill: 'url(#' + id + ')', class: 'curva-zona' }));
      svg.appendChild(el('path', { d: camino, class: 'curva-linea' }));
    }
    svg.appendChild(el('line', { x1: 0, x2: ancho, y1: base + 12, y2: base + 12, class: 'curva-suelo' }));
    var marca = el('g', { class: 'curva-marca' });
    var circulos = xs.map(function (x, i) {
      var c = el('circle', { cx: x.toFixed(1), cy: ys[i].toFixed(1), r: 4.5, class: 'curva-punto' });
      svg.appendChild(c);
      return c;
    });
    svg.appendChild(marca);
    if (n > 1) {
      svg.appendChild(el('text', { x: xs[0], y: alto - 4, 'text-anchor': 'start', class: 'eje' }, fechaCorta(puntos[0].fecha)));
      svg.appendChild(el('text', { x: xs[n - 1], y: alto - 4, 'text-anchor': 'end', class: 'eje' }, fechaCorta(puntos[n - 1].fecha)));
    }
    function elegir(i) {
      circulos.forEach(function (c, k) { c.setAttribute('r', k === i ? 6.5 : 4.5); c.classList.toggle('elegido', k === i); });
      marca.innerHTML = '';
      var x = xs[i], y = base + 6;
      marca.appendChild(el('path', { d: 'M' + (x - 7).toFixed(1) + ',' + (y + 8) + ' L' + (x + 7).toFixed(1) + ',' + (y + 8) + ' L' + x.toFixed(1) + ',' + y + ' Z', class: 'curva-triangulo' }));
      if (opciones.alElegir) opciones.alElegir(i);
    }
    svg.addEventListener('click', function (ev) {
      var r = svg.getBoundingClientRect();
      if (!r.width) return;
      var x = (ev.clientX - r.left) / r.width * ancho;
      var mejor = 0;
      xs.forEach(function (v, i) { if (Math.abs(v - x) < Math.abs(xs[mejor] - x)) mejor = i; });
      elegir(mejor);
    });
    elegir(opciones.elegido != null ? opciones.elegido : n - 1);
    contenedor.appendChild(svg);
  }

  // Curva que pasa por todos los puntos sin pasarse por arriba ni por abajo (cúbica monótona, Fritsch-Carlson).
  function caminoSuave(xs, ys) {
    var n = xs.length;
    if (n < 2) return '';
    var d = [], m = [];
    for (var i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
    m[0] = d[0]; m[n - 1] = d[n - 2];
    for (i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
    for (i = 0; i < n - 1; i++) {
      if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
      var a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
      if (s > 9) { var t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
    }
    var f = function (v) { return v.toFixed(1); };
    var c = 'M' + f(xs[0]) + ',' + f(ys[0]);
    for (i = 0; i < n - 1; i++) {
      var h3 = (xs[i + 1] - xs[i]) / 3;
      c += ' C' + f(xs[i] + h3) + ',' + f(ys[i] + m[i] * h3) + ' ' + f(xs[i + 1] - h3) + ',' + f(ys[i + 1] - m[i + 1] * h3) + ' ' + f(xs[i + 1]) + ',' + f(ys[i + 1]);
    }
    return c;
  }

  // El indicador de arco de Inicio, como los de Zepp Life (él, 2026-11-08): un arco de 240° abierto por abajo,
  // partido en tramos grises, el tramo de ahora en su color y un triangulito donde cae el valor.
  // opciones: { cortes: fracciones 0-1 donde acaba cada tramo (sin el 1 final), activo (índice), color,
  // fraccion (0-1, dónde va el triángulo; null = sin valor) }.
  function arco(opciones) {
    var cx = 60, cy = 58, r = 46, inicio = 150, barrido = 240, hueco = 2.5;
    var punto = function (ang, radio) {
      var a = ang * Math.PI / 180;
      return [cx + radio * Math.cos(a), cy + radio * Math.sin(a)];
    };
    var tramo = function (desde, hasta) {
      var a = punto(inicio + barrido * desde, r), b = punto(inicio + barrido * hasta, r);
      var grande = barrido * (hasta - desde) > 180 ? 1 : 0;
      return 'M' + a[0].toFixed(2) + ',' + a[1].toFixed(2) + ' A' + r + ',' + r + ' 0 ' + grande + ' 1 ' + b[0].toFixed(2) + ',' + b[1].toFixed(2);
    };
    var svg = el('svg', { viewBox: '0 0 120 92', class: 'arco', 'aria-hidden': 'true' });
    var limites = [0].concat(opciones.cortes || [], [1]);
    var h2 = hueco / barrido;
    for (var i = 0; i < limites.length - 1; i++) {
      var activo = opciones.fraccion != null && i === opciones.activo;
      svg.appendChild(el('path', {
        d: tramo(limites[i] + (i ? h2 : 0), limites[i + 1] - (i < limites.length - 2 ? h2 : 0)),
        class: 'arco-tramo' + (activo ? ' activo' : ''), style: activo ? 'stroke:' + opciones.color : '',
      }));
    }
    if (opciones.fraccion != null) {
      var ang = inicio + barrido * Math.min(1, Math.max(0, opciones.fraccion));
      var punta = punto(ang, r + 1), b1 = punto(ang - 6, r - 9), b2 = punto(ang + 6, r - 9);
      svg.appendChild(el('path', { d: 'M' + punta.join(',') + ' L' + b1.join(',') + ' L' + b2.join(',') + ' Z', class: 'arco-triangulo', style: 'fill:' + opciones.color }));
    }
    return svg;
  }

  return {
    arco: arco,
    curva: curva,
    dibujar: dibujar, comparar: comparar, evolucion: evolucion, fechaCorta: fechaCorta, textoPartes: textoPartes,
    anillo: anillo, anilloKcal: anilloKcal, barras: barras, fuego: fuego, miles: miles, num: num,
  };
})();
