# cl-domain-sale-landing

Landing **bilingüe (ES/EN)** de "dominio en venta" para publicar en todos los dominios `.cl`
adquiridos. Es **un solo archivo** que sirve para cualquier dominio: detecta el nombre solo
desde `window.location.hostname` y lo muestra como la dirección del hero.

Pensada como página de aparcamiento (*parking*) para dominios cazados con
[cl-domains-sniper](../cl-domains-sniper).

## Qué incluye

- **Auto-detección de dominio** — el mismo `index.html` funciona en `fran.cl`, `abc.cl`, etc.
- **Hero tipo omnibox** — el dominio se muestra como una dirección de navegador (candado · `https://` · dominio · cursor).
- **Sin precio fijo** — solo "haz tu oferta".
- **Dos vías de contacto** — botón `mailto` y formulario (Formspree) con *fallback* a `mailto`.
- **Tema claro/oscuro** — respeta el del sistema y tiene toggle propio.
- **Cero dependencias / offline** — todo inline; sin CDNs ni fuentes externas.

## Datos personales fuera del repo

El correo y el ID de Formspree **no se versionan**. Viven en `config.js` (en `.gitignore`).
El `index.html` trae solo *placeholders* neutros como respaldo.

```bash
cp config.example.js config.js   # y edita config.js con tus datos reales
```

`config.js`:

```js
window.LANDING_CONFIG = {
  contactEmail: "tu-correo@ejemplo.com",
  formspreeId:  "abcdwxyz"   // de https://formspree.io
};
```

> Nota: al desplegar, el correo del `mailto` queda visible en el HTML público (es una página
> de contacto). Usa una dirección dedicada. Lo que evita el `.gitignore` es que quede en el
> historial de git.

## Formulario (Formspree)

1. Crea un formulario gratis en <https://formspree.io> y copia su ID.
2. Ponlo en `config.js` (`formspreeId`).

Sin ID válido, el envío falla con elegancia y ofrece el `mailto` directo.

## Desarrollo local

```bash
python3 -m http.server 8000
# abre http://localhost:8000  (muestra "tudominio.cl" de ejemplo)
# forzar un dominio:  http://localhost:8000/?domain=fran.cl
```

## Despliegue

Sube `index.html` **y `config.js`** al hosting estático de cada dominio (o apunta todos al
mismo sitio):

- **GitHub Pages** — recuerda que `config.js` está en `.gitignore`; súbelo aparte o usa un
  secreto/CI para generarlo en el build.
- **Netlify / Cloudflare Pages / Vercel** — arrastra la carpeta o conecta el repo y añade
  `config.js` como archivo del deploy.
- **Cualquier bucket/servidor** — copia ambos archivos a la raíz.
