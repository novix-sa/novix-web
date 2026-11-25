"""Agrega a cada página las etiquetas para compartir (LinkedIn, WhatsApp, etc.) y las de idiomas para Google,
y arma las imágenes para compartir (1200x630) en assets/img/compartir/.

- og:title / og:description / og:image: la vista previa al compartir un enlace.
- hreflang: le avisa a Google que cada página existe en español, inglés (?lang=en) y portugués (?lang=pt).
  La etiqueta canonical la agrega assets/js/i18n.js según el idioma que se esté viendo.

Las etiquetas van entre <!-- etiquetas:inicio --> y <!-- etiquetas:fin --> antes de </head>; si ya están, se reemplazan.
Correrlo cuando se agrega una página o un artículo, o cambia un título o una descripción:
    python3 herramientas/generar-etiquetas.py
(herramientas/generar-paginas-blog.py ya lo corre al final.)
Necesita Pillow para las imágenes (python3 -m pip install --user pillow); sin Pillow, solo actualiza las etiquetas.
"""
import html
import os
import re

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DOMINIO = 'https://novix.com/'   # Google y las redes piden direcciones completas
CARPETA_IMG = 'assets/img/compartir'

# página -> imagen de origen para la vista previa
PAGINAS = {
    'index': 'assets/img/sitio/hero-inicio.jpg',
    'servicios': 'assets/img/sitio/quienes-somos.jpg',
    'manufactura': 'assets/img/industrias/manufactura.jpg',
    'retail': 'assets/img/industrias/retail.jpg',
    'utilities': 'assets/img/industrias/utilities.jpg',
    'energia': 'assets/img/industrias/energia.jpg',
    'transporte-infraestructura': 'assets/img/industrias/transporte-infraestructura.jpg',
    'educacion': 'assets/img/industrias/educacion.jpg',
    'salud': 'assets/img/industrias/salud.jpg',
    'servicios-financieros': 'assets/img/industrias/servicios-financieros.jpg',
    'telecomunicaciones': 'assets/img/industrias/telecomunicaciones.jpg',
    'historias-de-clientes': 'assets/img/sitio/hero-historias-de-clientes.jpg',
    'blog': 'assets/img/blog/analitica-avanzada-ia-demand-planning.jpg',
    'contacto': 'assets/img/sitio/contacto.jpg',
}
INICIO, FIN = '<!-- etiquetas:inicio (generadas con herramientas/generar-etiquetas.py; no editar a mano) -->', '<!-- etiquetas:fin -->'


def imagen(origen, nombre):
    """Recorta la foto a 1200x630, la oscurece abajo y le pone el logo blanco de Novix."""
    destino = os.path.join(RAIZ, CARPETA_IMG, nombre + '.jpg')
    try:
        from PIL import Image, ImageOps
    except ImportError:
        return os.path.exists(destino)
    os.makedirs(os.path.dirname(destino), exist_ok=True)
    im = ImageOps.fit(Image.open(os.path.join(RAIZ, origen)).convert('RGB'), (1200, 630), Image.LANCZOS)
    sombra = Image.new('L', (1, 630))
    for y in range(630):
        sombra.putpixel((0, y), int(170 * max(0, (y - 250) / 380)))
    negro = Image.new('RGB', (1200, 630), (29, 29, 27))
    im = Image.composite(negro, im, sombra.resize((1200, 630)))
    logo = Image.open(os.path.join(RAIZ, 'assets/img/logo-novix-blanco.png')).convert('RGBA')
    alto = 52
    logo = logo.resize((int(logo.width * alto / logo.height), alto), Image.LANCZOS)
    im.paste(logo, (64, 630 - 64 - alto), logo)
    im.save(destino, 'JPEG', quality=82, optimize=True, progressive=True)
    return True


def bloque(url, titulo, descripcion, img, tipo):
    e = lambda s: html.escape(s, quote=True)
    sep = '&' if '?' in url else '?'
    lineas = [
        INICIO,
        '<link rel="alternate" hreflang="es" href="%s">' % e(url),
        '<link rel="alternate" hreflang="en" href="%s%slang=en">' % (e(url), sep),
        '<link rel="alternate" hreflang="pt" href="%s%slang=pt">' % (e(url), sep),
        '<link rel="alternate" hreflang="x-default" href="%s">' % e(url),
        '<meta property="og:type" content="%s">' % tipo,
        '<meta property="og:site_name" content="Novix">',
        '<meta property="og:locale" content="es_LA">',
        '<meta property="og:locale:alternate" content="en_US">',
        '<meta property="og:locale:alternate" content="pt_BR">',
        '<meta property="og:title" content="%s">' % e(titulo),
        '<meta property="og:description" content="%s">' % e(descripcion),
        '<meta property="og:url" content="%s">' % e(url),
    ]
    if img:
        lineas += ['<meta property="og:image" content="%s">' % e(DOMINIO + CARPETA_IMG + '/' + img + '.jpg'),
                   '<meta property="og:image:width" content="1200">',
                   '<meta property="og:image:height" content="630">',
                   '<meta name="twitter:card" content="summary_large_image">']
    lineas.append(FIN)
    return '\n'.join(lineas) + '\n'


def poner(archivo, contenido):
    s = open(archivo, encoding='utf-8').read()
    if INICIO in s:
        a = s.index(INICIO); b = s.index(FIN, a) + len(FIN) + 1
        s = s[:a] + s[b:]
    i = s.index('</head>')
    s = s[:i] + contenido + s[i:]
    with open(archivo + '.tmp', 'w', encoding='utf-8', newline='') as o:
        o.write(s)
    os.replace(archivo + '.tmp', archivo)


def datos(archivo):
    s = open(archivo, encoding='utf-8').read(20000)
    t = re.search(r'<title>([^<]*)</title>', s)
    d = re.search(r'<meta name="description" content="([^"]*)"', s)
    return (html.unescape(t.group(1)) if t else 'Novix'), (html.unescape(d.group(1)) if d else '')


def main(solo_blog=False):
    n = 0
    if not solo_blog:
        for p, origen in PAGINAS.items():
            archivo = os.path.join(RAIZ, p + '.html')
            titulo, desc = datos(archivo)
            url = DOMINIO if p == 'index' else DOMINIO + p + '.html'
            ok = imagen(origen, p)
            poner(archivo, bloque(url, titulo, desc, p if ok else None, 'website'))
            n += 1
    blog = os.path.join(RAIZ, 'blog')
    for d in sorted(os.listdir(blog)):
        archivo = os.path.join(blog, d, 'index.html')
        if not (os.path.exists(archivo) and 'generar-paginas-blog.py' in open(archivo, encoding='utf-8').read(2000)):
            continue
        titulo, desc = datos(archivo)
        titulo = re.sub(r'\s+—\s+Novix$', '', titulo)
        origen = 'assets/img/blog/%s.jpg' % d
        ok = os.path.exists(os.path.join(RAIZ, origen)) and imagen(origen, 'blog-' + d)
        poner(archivo, bloque(DOMINIO + 'blog/' + d + '/', titulo, desc, ('blog-' + d) if ok else None, 'article'))
        n += 1
    print('páginas con etiquetas:', n)


if __name__ == '__main__':
    main()
