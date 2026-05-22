# Portal de Proveedores — Magnusson Coke & Minerals

Portal web para que tus proveedores suban facturas PDF y comprobantes XML (CFDI).

---

## Requisitos del servidor

- Node.js 18 o superior
- npm

---

## Instalación (3 pasos)

```bash
# 1. Entra a la carpeta
cd supplier-portal

# 2. Instala dependencias
npm install

# 3. Inicia el servidor
node server.js
```

El portal estará disponible en: `http://tu-servidor:3000`

---

## Cambiar la contraseña del admin

Edita `server.js` línea 10, o mejor usa variables de entorno:

```bash
ADMIN_PASS=mi_contraseña_segura node server.js
```

---

## URLs

| URL | Quién la usa |
|-----|-------------|
| `http://tu-servidor:3000/` | Tus proveedores |
| `http://tu-servidor:3000/admin` | Tú (pide usuario/contraseña) |

Credenciales por defecto: usuario `admin`, contraseña `magnusson2026`
**Cámbialas antes de poner en producción.**

---

## Correr en background (PM2)

```bash
npm install -g pm2
pm2 start server.js --name portal-proveedores
pm2 save && pm2 startup
```

---

## Nginx (para usar con dominio propio / HTTPS)

```nginx
server {
    listen 443 ssl;
    server_name proveedores.tuempresa.com;
    ssl_certificate     /ruta/cert.pem;
    ssl_certificate_key /ruta/key.pem;
    client_max_body_size 25M;
    location / {
        proxy_pass http://localhost:3000;
        proxy_set_header Host $host;
    }
}
```

---

## Estructura

```
supplier-portal/
├── server.js       ← Backend Node.js
├── package.json
├── db.json         ← Base de datos (se crea automáticamente)
├── uploads/        ← Archivos subidos (se crea automáticamente)
│   └── SUB-xxx/
│       ├── factura.pdf
│       └── cfdi.xml
└── public/
    ├── index.html  ← Portal del proveedor
    └── admin.html  ← Panel de administración
```

---

## Checklist de producción

- [ ] Cambiar `ADMIN_PASS`
- [ ] Activar HTTPS (Let's Encrypt es gratuito)
- [ ] Backup periódico de `db.json` y carpeta `uploads/`
- [ ] Abrir solo el puerto necesario en el firewall

---

*Magnusson Coke & Minerals S. de R.L. de C.V.*

---

## Configuración de correos (Outlook)

Agrega estas variables de entorno al iniciar el servidor:

```bash
PORT=3000 \
ADMIN_USER=admin \
ADMIN_PASS=tu_contraseña \
ADMIN_EMAIL=tu_correo_interno@magnusson.com \
SMTP_USER=tu_correo@outlook.com \
SMTP_PASS=tu_contraseña_de_outlook \
PORTAL_URL=https://proveedores.tuempresa.com \
node server.js
```

### Correos que se envían automáticamente

| Evento | Destinatario | Asunto |
|--------|-------------|--------|
| Proveedor sube documentos | **Tú** (ADMIN_EMAIL) | `[Nuevo envío] Empresa — SUB-xxx` |
| Proveedor sube documentos | **Proveedor** | `Documentos recibidos — Folio SUB-xxx` |
| Cambias estado a "En revisión" | **Proveedor** | `Actualización de tu envío — En revisión` |
| Cambias estado a "Aprobado" | **Proveedor** | `Actualización de tu envío — Aprobado` |
| Cambias estado a "Rechazado" | **Proveedor** | `Actualización de tu envío — Rechazado` |

> Si el correo no está configurado, el portal sigue funcionando normalmente — solo imprime una advertencia en consola.
