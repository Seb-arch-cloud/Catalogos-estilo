// Catálogos Estilo — catálogo público de productos en stock.
// Pide los productos a Apps Script, que responde solo con datos
// públicos. El precio de compra vive en la hoja privada y nunca
// llega al navegador de la clienta.
//
// Lista de pedido: la clienta agrega varios productos y los envía
// en un solo mensaje de WhatsApp, sin escribir los nombres uno
// por uno. La lista se guarda en su navegador.
(function () {
  "use strict";

  var seccion = document.getElementById("productos-stock");
  if (!seccion) return;

  var estado = document.getElementById("stock-estado");
  var grilla = document.getElementById("stock-grilla");
  var buscador = document.getElementById("stock-buscar");
  var contenedorChips = seccion.querySelector(".stock-chips");
  var vermasWrap = document.getElementById("stock-vermas-wrap");
  var vermas = document.getElementById("stock-vermas");
  var botonFlotante = document.getElementById("lista-flotante");
  var overlay = document.getElementById("lista-overlay");
  var hoja = document.getElementById("lista-hoja");
  var itemsEl = document.getElementById("lista-items");
  var totalEl = document.getElementById("lista-total-valor");
  var enviarEl = document.getElementById("lista-enviar");
  var cerrarEl = document.getElementById("lista-cerrar");
  var config = window.CATALOGOS_STOCK || {};
  var whatsapp = config.whatsapp || "573008768112";
  var productos = [];
  var porId = {};
  var marcaActiva = "";
  var POR_PAGINA = 24;
  var limite = POR_PAGINA;
  var CLAVE_CACHE = "ce_stock_cache_v1";
  var CLAVE_LISTA = "ce_lista_pedido_v1";
  var lista = {};
  try {
    lista = JSON.parse(window.localStorage.getItem(CLAVE_LISTA) || "{}") || {};
  } catch (e) {
    lista = {};
  }

  function escapar(texto) {
    return String(texto == null ? "" : texto)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function precio(valor) {
    if (!valor) return "Consultar precio";
    return "$" + Number(valor).toLocaleString("es-CO");
  }

  function normalizar(texto) {
    return String(texto || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  }

  function guardarLista() {
    try {
      window.localStorage.setItem(CLAVE_LISTA, JSON.stringify(lista));
    } catch (e) { /* Sin espacio en el celular: no pasa nada. */ }
  }

  // Al llegar productos (caché o frescos), la lista guardada se
  // depura: fuera lo que ya no existe o no tiene stock, y ninguna
  // cantidad mayor al stock disponible.
  function depurarLista() {
    Object.keys(lista).forEach(function (id) {
      var p = porId[id];
      var n = Math.floor(Number(lista[id]) || 0);
      if (!p || p.stock <= 0 || n <= 0) delete lista[id];
      else lista[id] = Math.min(n, p.stock);
    });
    guardarLista();
  }

  function fijarProductos(nuevos) {
    productos = nuevos || [];
    porId = {};
    productos.forEach(function (p) { porId[p.id] = p; });
    depurarLista();
  }

  function totalUnidades() {
    return Object.keys(lista).reduce(function (s, id) { return s + lista[id]; }, 0);
  }

  function totalValor() {
    return Object.keys(lista).reduce(function (s, id) {
      return s + lista[id] * Number(porId[id].precio_venta || 0);
    }, 0);
  }

  function mensajeWhatsApp() {
    var ids = Object.keys(lista);
    var lineas = [
      "Hola, vengo de la web de Catálogos Estilo y quiero preguntar por estos productos en stock:",
      ""
    ];
    ids.forEach(function (id, i) {
      var p = porId[id];
      lineas.push((i + 1) + ". " + lista[id] + " × " + p.nombre +
        " (" + p.marca + ") — " + precio(lista[id] * p.precio_venta));
    });
    lineas.push("", "Total: " + precio(totalValor()),
      "¿Me confirmas si siguen disponibles? Gracias.");
    return lineas.join("\n");
  }

  function cerrarHoja() {
    if (overlay) overlay.hidden = true;
    if (hoja) hoja.hidden = true;
  }

  function ocultarSeccion() {
    seccion.hidden = true;
    Array.prototype.forEach.call(
      document.querySelectorAll("a[data-stock-link]"),
      function (enlace) { enlace.hidden = true; }
    );
    if (botonFlotante) botonFlotante.hidden = true;
    document.body.classList.remove("con-lista");
    cerrarHoja();
  }

  function pintarFlotante() {
    if (!botonFlotante) return;
    var n = totalUnidades();
    botonFlotante.hidden = n === 0 || seccion.hidden;
    document.body.classList.toggle("con-lista", n > 0 && !seccion.hidden);
    botonFlotante.textContent = "Mi lista (" + n + ") · " + precio(totalValor());
  }

  function pintarLista() {
    if (!itemsEl) { pintarFlotante(); return; }
    var ids = Object.keys(lista);
    if (!ids.length) {
      itemsEl.innerHTML = '<p class="lista-vacia">Tu lista está vacía. ' +
        "Agrega los productos que te gusten y envíalos todos en un solo mensaje.</p>";
    } else {
      itemsEl.innerHTML = ids.map(function (id) {
        var p = porId[id], n = lista[id];
        var foto = p.imagen_url
          ? '<img src="' + escapar(p.imagen_url) + '" alt="">'
          : '<img alt="">';
        return '<div class="lista-item">' + foto
          + '<div><div class="lista-item-nombre">' + escapar(p.nombre) + "</div>"
          + '<div class="lista-item-meta">' + escapar(p.marca) + " · " +
            precio(p.precio_venta) + " c/u" +
            (n >= p.stock ? " · es todo lo que hay" : "") + "</div>"
          + '<div class="lista-item-sub">' + precio(n * p.precio_venta) + "</div></div>"
          + '<div class="lista-controles"><div class="lista-qty">'
          + '<button type="button" data-accion="menos" data-id="' + escapar(id) +
            '" aria-label="Quitar uno">−</button>'
          + "<strong>" + n + "</strong>"
          + '<button type="button" data-accion="mas" data-id="' + escapar(id) +
            '" aria-label="Agregar uno"' + (n >= p.stock ? " disabled" : "") + ">+</button></div>"
          + '<button type="button" class="lista-quitar" data-accion="quitar" data-id="' +
            escapar(id) + '">Quitar</button></div></div>';
      }).join("");
    }
    if (totalEl) totalEl.textContent = precio(totalValor());
    if (enviarEl) {
      enviarEl.href = "https://wa.me/" + whatsapp +
        "?text=" + encodeURIComponent(mensajeWhatsApp());
      enviarEl.style.display = ids.length ? "block" : "none";
    }
    pintarFlotante();
  }

  function pintar() {
    var texto = normalizar(buscador.value.trim());
    var visibles = productos.filter(function (p) {
      var coincideMarca = !marcaActiva || p.marca === marcaActiva;
      var contenido = normalizar(p.nombre + " " + p.marca + " " + (p.descripcion || ""));
      return coincideMarca && (!texto || contenido.indexOf(texto) !== -1);
    });

    if (!productos.length) { ocultarSeccion(); return; }
    if (!visibles.length) {
      grilla.innerHTML = "";
      estado.textContent = "No encontramos productos con esa búsqueda. Prueba con otra palabra o escríbenos por WhatsApp.";
      estado.hidden = false;
      if (vermasWrap) vermasWrap.hidden = true;
      pintarLista();
      return;
    }

    estado.hidden = true;
    grilla.innerHTML = visibles.slice(0, limite).map(function (p) {
      var disponible = p.stock > 0;
      var enLista = lista[p.id] || 0;
      var lleno = disponible && enLista >= p.stock;
      var foto = p.imagen_url
        ? '<img src="' + escapar(p.imagen_url) + '" alt="' + escapar(p.nombre) + '" loading="lazy">'
        : "E";
      var descripcion = p.descripcion
        ? '<p class="stock-description">' + escapar(p.descripcion) + "</p>"
        : "";
      var mensaje = "Hola, vengo de la web y quiero preguntar por este producto en stock: " +
        p.nombre + " (" + p.marca + "), " + precio(p.precio_venta) +
        ". ¿Me confirmas si sigue disponible?";
      // Cantidad solo cuando aporta, sin sonar a presión:
      // última unidad, o cuántas quedan si hay varias.
      var etiqueta = !disponible ? "Sin stock por ahora"
        : p.stock === 1 ? "Última unidad"
        : p.stock >= 5 ? "Quedan " + p.stock + " unidades"
        : "Disponible";
      var enlace = "https://wa.me/" + whatsapp +
        "?text=" + encodeURIComponent(mensaje);
      var textoBoton = !disponible ? "Sin stock por ahora"
        : lleno ? "Ya está en tu lista (" + enLista + ")"
        : enLista ? "En tu lista (" + enLista + ") · Agregar otro"
        : "Agregar a mi lista";

      return '<article class="stock-card">'
        + '<div class="stock-photo">' + foto + "</div>"
        + '<div class="stock-card-body">'
        + '<div class="stock-brand">' + escapar(p.marca) + "</div>"
        + '<h3 class="stock-name">' + escapar(p.nombre) + "</h3>"
        + descripcion
        + '<div class="stock-price">' + precio(p.precio_venta) + "</div>"
        + '<span class="stock-badge ' + (disponible ? "stock-badge-ok" : "stock-badge-out") + '">'
        + etiqueta + "</span>"
        + '<div class="stock-actions">'
        + '<button type="button" class="stock-add" data-agregar="' + escapar(p.id) + '"'
        + ((!disponible || lleno) ? " disabled" : "") + ">" + textoBoton + "</button>"
        + '<a class="stock-direct" href="' + enlace + '" target="_blank" rel="noopener"'
        + (disponible ? "" : ' aria-disabled="true" tabindex="-1"') + ">"
        + "Pedir solo este por WhatsApp</a>"
        + "</div></div></article>";
    }).join("");

    if (vermasWrap && vermas) {
      vermasWrap.hidden = visibles.length <= limite;
      if (!vermasWrap.hidden) {
        vermas.textContent = "Ver más productos (" + (visibles.length - limite) + " más)";
      }
    }
    pintarLista();
  }

  // Los filtros se arman solos con las marcas que haya en stock,
  // para que una marca nueva (Yanbal, Avon, Novaventa…) aparezca
  // sin tocar el código.
  function pintarChips() {
    if (!contenedorChips) return;
    var marcas = [];
    productos.forEach(function (p) {
      if (p.marca && marcas.indexOf(p.marca) === -1) marcas.push(p.marca);
    });
    marcas.sort();
    if (marcaActiva && marcas.indexOf(marcaActiva) === -1) marcaActiva = "";
    var html = '<button class="stock-chip" type="button" data-marca="" aria-pressed="'
      + (marcaActiva === "" ? "true" : "false") + '">Todas</button>';
    marcas.forEach(function (marca) {
      html += '<button class="stock-chip" type="button" data-marca="' + escapar(marca)
        + '" aria-pressed="' + (marcaActiva === marca ? "true" : "false") + '">'
        + escapar(marca) + "</button>";
    });
    contenedorChips.innerHTML = html;
    Array.prototype.forEach.call(
      contenedorChips.querySelectorAll(".stock-chip"),
      function (chip) {
        chip.addEventListener("click", function () {
          marcaActiva = chip.dataset.marca || "";
          limite = POR_PAGINA;
          pintarChips();
          pintar();
        });
      }
    );
  }

  buscador.addEventListener("input", function () {
    limite = POR_PAGINA;
    pintar();
  });

  if (vermas) {
    vermas.addEventListener("click", function () {
      limite += POR_PAGINA;
      pintar();
    });
  }

  grilla.addEventListener("click", function (e) {
    var boton = e.target.closest ? e.target.closest("[data-agregar]") : null;
    if (!boton || boton.disabled) return;
    var p = porId[boton.dataset.agregar];
    if (!p) return;
    lista[p.id] = Math.min((lista[p.id] || 0) + 1, p.stock);
    guardarLista();
    pintar();
  });

  if (itemsEl) {
    itemsEl.addEventListener("click", function (e) {
      var boton = e.target.closest ? e.target.closest("[data-accion]") : null;
      if (!boton || boton.disabled) return;
      var id = boton.dataset.id;
      var p = porId[id];
      if (!p) return;
      if (boton.dataset.accion === "mas") {
        lista[id] = Math.min((lista[id] || 0) + 1, p.stock);
      }
      if (boton.dataset.accion === "menos") {
        lista[id] = (lista[id] || 0) - 1;
        if (lista[id] <= 0) delete lista[id];
      }
      if (boton.dataset.accion === "quitar") delete lista[id];
      guardarLista();
      pintar();
    });
  }

  if (botonFlotante) {
    botonFlotante.addEventListener("click", function () {
      if (overlay) overlay.hidden = false;
      if (hoja) hoja.hidden = false;
      pintarLista();
    });
  }
  if (overlay) overlay.addEventListener("click", cerrarHoja);
  if (cerrarEl) cerrarEl.addEventListener("click", cerrarHoja);
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") cerrarHoja();
  });

  var configurado = config.urlApi &&
    config.urlApi.indexOf("PEGA_AQUI") === -1;

  // Vista previa autónoma: datos ya incluidos en la página.
  if (config.productosPrecargados) {
    fijarProductos(config.productosPrecargados);
    pintarChips();
    pintar();
    return;
  }

  if (!configurado) { ocultarSeccion(); return; }

  // Apps Script puede tardar unos segundos en responder. Si esta
  // clienta ya vio el stock antes, mostramos esa copia al instante
  // mientras llega la información fresca.
  var hayCache = false;
  try {
    var cache = JSON.parse(window.localStorage.getItem(CLAVE_CACHE) || "null");
    if (cache && cache.productos) {
      fijarProductos(cache.productos);
      hayCache = true;
      pintarChips();
      pintar();
    }
  } catch (e) {
    hayCache = false;
  }

  fetch(config.urlApi + "?accion=publicos")
    .then(function (respuesta) { return respuesta.json(); })
    .then(function (datos) {
      if (!datos || !datos.ok) throw new Error("Respuesta no válida");
      fijarProductos(datos.productos || []);
      pintarChips();
      try {
        window.localStorage.setItem(CLAVE_CACHE, JSON.stringify({
          fecha: Date.now(),
          productos: productos
        }));
      } catch (e) { /* Sin espacio en el celular: no pasa nada. */ }
      pintar();
    })
    .catch(function () {
      // Si no hay conexión y tampoco copia guardada, la sección se
      // oculta sin mostrar un error técnico; el resto de la web
      // sigue funcionando igual.
      if (!hayCache) ocultarSeccion();
    });
})();
