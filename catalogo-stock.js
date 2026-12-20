// Catálogos Estilo — catálogo público de productos en stock.
// Pide los productos a Apps Script, que responde solo con datos
// públicos. El precio de compra vive en la hoja privada y nunca
// llega al navegador de la clienta.
(function () {
  "use strict";

  var seccion = document.getElementById("productos-stock");
  if (!seccion) return;

  var estado = document.getElementById("stock-estado");
  var grilla = document.getElementById("stock-grilla");
  var buscador = document.getElementById("stock-buscar");
  var contenedorChips = seccion.querySelector(".stock-chips");
  var config = window.CATALOGOS_STOCK || {};
  var productos = [];
  var marcaActiva = "";

  function ocultarSeccion() {
    seccion.hidden = true;
    Array.prototype.forEach.call(
      document.querySelectorAll("a[data-stock-link]"),
      function (enlace) { enlace.hidden = true; }
    );
  }
  var CLAVE_CACHE = "ce_stock_cache_v1";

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
      return;
    }

    estado.hidden = true;
    grilla.innerHTML = visibles.map(function (p) {
      var disponible = p.stock > 0;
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
      var enlace = "https://wa.me/" + (config.whatsapp || "573008768112") +
        "?text=" + encodeURIComponent(mensaje);

      return '<article class="stock-card">'
        + '<div class="stock-photo">' + foto + "</div>"
        + '<div class="stock-card-body">'
        + '<div class="stock-brand">' + escapar(p.marca) + "</div>"
        + '<h3 class="stock-name">' + escapar(p.nombre) + "</h3>"
        + descripcion
        + '<div class="stock-price">' + precio(p.precio_venta) + "</div>"
        + '<span class="stock-badge ' + (disponible ? "stock-badge-ok" : "stock-badge-out") + '">'
        + etiqueta + "</span>"
        + '<div class="stock-wa"><a href="' + enlace + '" target="_blank" rel="noopener"'
        + (disponible ? "" : ' aria-disabled="true" tabindex="-1"') + ">"
        + (disponible ? "Pedir por WhatsApp" : "Sin stock por ahora")
        + "</a></div></div></article>";
    }).join("");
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
          pintarChips();
          pintar();
        });
      }
    );
  }

  buscador.addEventListener("input", pintar);

  var configurado = config.urlApi &&
    config.urlApi.indexOf("PEGA_AQUI") === -1;

  // Vista previa autónoma: datos ya incluidos en la página.
  if (config.productosPrecargados) {
    productos = config.productosPrecargados;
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
      productos = cache.productos;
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
      productos = datos.productos || [];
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
