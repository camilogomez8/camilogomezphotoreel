/**
 * FRONT ROW — disco de fotos en Apps Script
 *
 * Cómo funciona:
 *   Una carpeta de Drive ("Front Row") con una subcarpeta por disco.
 *   Cada foto que subas a una subcarpeta aparece en ese disco.
 *
 *   Nombre de la subcarpeta  -> botón del disco. Empieza con un número para ordenarlos:
 *                               "1 Live · A", "2 Live · B", "3 Landscapes"
 *   Descripción de la subcarpeta (opcional, clic derecho > Información del archivo):
 *                               línea 1 = título grande del centro (ej. FRONT ROW)
 *                               línea 2 = subtítulo (ej. LIVE MUSIC, UP CLOSE)
 *   Orden de las fotos        -> por nombre de archivo (01.jpg, 02.jpg...)
 *   Pie de foto               -> la descripción del archivo en Drive (opcional)
 *
 *   Para personalizar el destinatario agrega ?para=Nombre al final del enlace.
 */

const VERSION = 'v4';               // cambia este número y la caché vieja se ignora
const CACHE_KEY = 'reels_' + VERSION;

const CONFIG = {
  carpetaRaiz: 'Front Row',          // nombre de la carpeta en tu Drive
  paraPorDefecto: 'Jenna Murray',    // "a reel for ..." si el enlace no trae ?para=
  nombre: 'Camilo Gómez Forero',
  ciudad: 'Bogotá, Colombia',
  instagram: 'camilogomez8',
  // bio corta del lado izquierdo (en inglés porque la página está en inglés)
  bio: 'Journalist in Bogotá by day, concert photographer by night. I\'ve photographed Coachella, Lollapalooza, Boston Calling and Festival Estéreo Picnic, always as an amateur and always learning.',
  equipo: 'Sony A7 III · FE 24–240 mm',
  minutosCache: 10,                  // cada cuánto relee Drive
  fotosPorDisco: 10,                 // fotos sueltas: cuántas por disco
  hojaPies: 'Pies de foto'           // hoja de cálculo dentro de Front Row con los pies de foto
};

function doGet(e) {
  const para = (e && e.parameter && e.parameter.para) || CONFIG.paraPorDefecto;
  if (e && e.parameter && e.parameter.refresh) CacheService.getScriptCache().remove(CACHE_KEY);
  const data = {
    reels: getReels_(),
    para: para,
    nombre: CONFIG.nombre,
    ciudad: CONFIG.ciudad,
    instagram: CONFIG.instagram,
    bio: CONFIG.bio,
    equipo: CONFIG.equipo,
    version: VERSION
  };
  const t = HtmlService.createTemplateFromFile('Index');
  // "<" escapado para que un pie de foto nunca pueda cerrar el <script>
  t.dataJson = JSON.stringify(data).replace(/</g, '\\u003c');
  return t.evaluate()
    .setTitle('Front Row — a reel' + (para ? ' for ' + para : ''))
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/** Lee las carpetas de Drive (con caché para que cargue rápido). */
function getReels_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get(CACHE_KEY);
  if (hit) return JSON.parse(hit);

  const root = getRoot_();
  const caps = getCaptions_(root);
  const folders = [];
  const it = root.getFolders();
  while (it.hasNext()) folders.push(it.next());
  folders.sort((a, b) => a.getName().localeCompare(b.getName(), 'es', { numeric: true }));
  // las fotos sueltas dentro de "Front Row" (sin subcarpeta) también forman un disco
  folders.unshift(root);

  const reels = [];
  const per = CONFIG.fotosPorDisco;
  const letras = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

  folders.forEach(folder => {
    const files = [];
    const fi = folder.getFiles();
    while (fi.hasNext()) {
      const f = fi.next();
      if (String(f.getMimeType()).indexOf('image/') === 0) files.push(f);
    }
    if (!files.length) return;
    files.sort((a, b) => a.getName().localeCompare(b.getName(), 'es', { numeric: true }));

    // fotos sueltas en "Front Row" = discos de conciertos. Cada subcarpeta = su propio disco.
    const isRoot = folder.getId() === root.getId();
    const base = isRoot ? 'Live' : (folder.getName().replace(/^\s*\d+[\s.\-_·]*/, '').trim() || folder.getName());
    const desc = isRoot ? ['FRONT ROW', 'LIVE MUSIC, UP CLOSE'] : (folder.getDescription() || '').split('\n').map(x => x.trim());
    const parts = Math.ceil(files.length / per);

    // si una carpeta tiene más fotos que fotosPorDisco, se parte en A, B, C...
    for (let k = 0; k < parts; k++) {
      const chunk = files.slice(k * per, (k + 1) * per);
      const name = parts > 1 ? base + ' · ' + letras[k % 26] : base;
      reels.push({
        btn: name,
        title: (desc[0] || base).toUpperCase(),
        sub: (desc[1] || '').toUpperCase(),
        tag: name.toUpperCase(),
        total: files.length,
        photos: chunk.map((f, j) => ({ f: f.getId(), n: k * per + j + 1, c: caps[f.getId()] || caps['name:' + f.getName()] || (f.getDescription() || '').trim() }))
      });
    }
  });

  if (reels.length) {
    try { cache.put(CACHE_KEY, JSON.stringify(reels), CONFIG.minutosCache * 60); } catch (err) {}
  }
  return reels;
}

/** Si hay varias carpetas con el mismo nombre, usa la que tenga más fotos. */
function getRoot_() {
  const it = DriveApp.getFoldersByName(CONFIG.carpetaRaiz);
  let best = null, bestN = -1;
  while (it.hasNext()) {
    const f = it.next();
    if (f.isTrashed()) continue;
    const n = countImages_(f);
    if (n > bestN) { best = f; bestN = n; }
  }
  if (best) return best;
  configurar();
  return DriveApp.getFoldersByName(CONFIG.carpetaRaiz).next();
}

function countImages_(folder) {
  let n = 0;
  const files = folder.getFiles();
  while (files.hasNext()) if (String(files.next().getMimeType()).indexOf('image/') === 0) n++;
  const subs = folder.getFolders();
  while (subs.hasNext()) n += countImages_(subs.next());
  return n;
}

/** Correr si algo no aparece: escribe en el registro qué ve el script. */
function diagnosticar() {
  CacheService.getScriptCache().remove(CACHE_KEY);
  const it = DriveApp.getFoldersByName(CONFIG.carpetaRaiz);
  let k = 0;
  while (it.hasNext()) {
    const f = it.next(); k++;
    Logger.log('Carpeta "%s" %s  -> %s fotos en total%s', f.getName(), f.getUrl(), countImages_(f), f.isTrashed() ? ' (EN LA PAPELERA)' : '');
    const files = f.getFiles();
    while (files.hasNext()) { const x = files.next(); Logger.log('   suelto: %s  (%s)', x.getName(), x.getMimeType()); }
    const subs = f.getFolders();
    while (subs.hasNext()) {
      const s = subs.next(); Logger.log('   subcarpeta "%s"', s.getName());
      const fs = s.getFiles();
      while (fs.hasNext()) { const x = fs.next(); Logger.log('      %s  (%s)', x.getName(), x.getMimeType()); }
    }
  }
  if (!k) Logger.log('No hay ninguna carpeta llamada "%s".', CONFIG.carpetaRaiz);
  const r = getReels_();
  Logger.log('Discos que vería la página: %s', r.map(x => x.btn + ' (' + x.photos.length + ')').join(', ') || 'ninguno');
}

/**
 * Correr UNA VEZ al empezar: crea la carpeta "Front Row" con tres discos vacíos.
 * Después sube tus fotos a cada subcarpeta.
 */
function configurar() {
  let root;
  const it = DriveApp.getFoldersByName(CONFIG.carpetaRaiz);
  root = it.hasNext() ? it.next() : DriveApp.createFolder(CONFIG.carpetaRaiz);
  [
    ['1 Live · A', 'FRONT ROW\nLIVE MUSIC, UP CLOSE'],
    ['2 Live · B', 'FRONT ROW\nLIVE MUSIC, UP CLOSE'],
    ['3 Landscapes', 'LANDSCAPES\nCITIES, ON FOOT']
  ].forEach(([name, desc]) => {
    if (!root.getFoldersByName(name).hasNext()) root.createFolder(name).setDescription(desc);
  });
  Logger.log('Listo: ' + root.getUrl());
}

/**
 * Correr cada vez que subas fotos nuevas:
 * las deja visibles con el enlace (si no, no cargan en la página) y borra la caché.
 */
function publicarFotos() {
  const root = getRoot_();
  let n = 0;
  const all = [root];
  const sub = root.getFolders();
  while (sub.hasNext()) all.push(sub.next());
  all.forEach(folder => {
    const files = folder.getFiles();
    while (files.hasNext()) {
      const f = files.next();
      if (String(f.getMimeType()).indexOf('image/') !== 0) continue;
      if (f.getSharingAccess() !== DriveApp.Access.ANYONE_WITH_LINK) {
        f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
        n++;
      }
    }
  });
  CacheService.getScriptCache().remove(CACHE_KEY);
  const nuevas = prepararPies();
  Logger.log(n + ' fotos nuevas publicadas. ' + nuevas + ' filas nuevas en "' + CONFIG.hojaPies + '".');
}


/* ───────────── Pies de foto en una hoja de cálculo ───────────── */

/** Busca la hoja "Pies de foto" dentro de Front Row (o null si no existe). */
function getCaptionSheet_(root) {
  const it = root.getFilesByType(MimeType.GOOGLE_SHEETS);
  while (it.hasNext()) {
    const f = it.next();
    if (f.getName() === CONFIG.hojaPies) return SpreadsheetApp.open(f).getSheets()[0];
  }
  return null;
}

/** Lee la hoja: devuelve { idDeLaFoto: pie, 'name:archivo.jpg': pie }. */
function getCaptions_(root) {
  const out = {};
  const sh = getCaptionSheet_(root);
  if (!sh || sh.getLastRow() < 2) return out;
  sh.getRange(2, 1, sh.getLastRow() - 1, 4).getValues().forEach(([archivo, disco, pie, id]) => {
    pie = String(pie || '').trim();
    if (!pie) return;
    if (id) out[String(id)] = pie;
    if (archivo) out['name:' + archivo] = pie;
  });
  return out;
}

/**
 * Crea la hoja "Pies de foto" dentro de Front Row (si no existe) y agrega
 * una fila por cada foto que todavía no esté. Tú solo llenas la columna C.
 * publicarFotos() la llama sola, así que las fotos nuevas aparecen en la hoja.
 */
function prepararPies() {
  const root = getRoot_();
  let sh = getCaptionSheet_(root);
  if (!sh) {
    const ss = SpreadsheetApp.create(CONFIG.hojaPies);
    DriveApp.getFileById(ss.getId()).moveTo(root);
    sh = ss.getSheets()[0];
    sh.setName('Pies');
    sh.getRange(1, 1, 1, 4).setValues([['Archivo', 'Disco', 'Pie de foto', 'ID (no tocar)']])
      .setFontWeight('bold').setBackground('#f3d27a');
    sh.setFrozenRows(1);
    sh.setColumnWidth(1, 200); sh.setColumnWidth(2, 140); sh.setColumnWidth(3, 460); sh.setColumnWidth(4, 120);
    sh.hideColumns(4);
  }
  const have = {};
  if (sh.getLastRow() > 1) sh.getRange(2, 4, sh.getLastRow() - 1, 1).getValues().forEach(r => have[r[0]] = true);

  const rows = [];
  const add = (folder, disco) => {
    const files = [];
    const it = folder.getFiles();
    while (it.hasNext()) {
      const f = it.next();
      if (String(f.getMimeType()).indexOf('image/') === 0 && !have[f.getId()]) files.push(f);
    }
    files.sort((a, b) => a.getName().localeCompare(b.getName(), 'es', { numeric: true }));
    files.forEach(f => rows.push([f.getName(), disco, (f.getDescription() || '').trim(), f.getId()]));
  };
  add(root, 'Live');
  const subs = [];
  const si = root.getFolders();
  while (si.hasNext()) subs.push(si.next());
  subs.sort((a, b) => a.getName().localeCompare(b.getName(), 'es', { numeric: true }))
      .forEach(sf => add(sf, sf.getName().replace(/^\s*\d+[\s.\-_·]*/, '')));

  if (rows.length) sh.getRange(sh.getLastRow() + 1, 1, rows.length, 4).setValues(rows);
  CacheService.getScriptCache().remove(CACHE_KEY);
  return rows.length;
}
