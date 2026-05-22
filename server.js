import express    from 'express';
import multer     from 'multer';
import path       from 'path';
import fs         from 'fs';
import basicAuth  from 'express-basic-auth';
import { Low }    from 'lowdb';
import { JSONFile } from 'lowdb/node';
import { fileURLToPath } from 'url';
import { randomBytes }   from 'crypto';
import nodemailer from 'nodemailer';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app  = express();
const PORT = process.env.PORT || 3000;

// ── Config ────────────────────────────────────────────────────────────────────
const ADMIN_USER  = process.env.ADMIN_USER  || 'admin';
const ADMIN_PASS  = process.env.ADMIN_PASS  || 'magnusson2026';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'tu_correo@magnusson.com'; // where YOU receive alerts
const PORTAL_URL  = process.env.PORTAL_URL  || 'http://localhost:3000';   // public URL of your server

// Outlook SMTP credentials
const SMTP_USER = process.env.SMTP_USER || 'tu_correo@outlook.com';
const SMTP_PASS = process.env.SMTP_PASS || 'tu_contraseña_de_outlook';

const UPLOAD_DIR = path.join(__dirname, 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// ── Email transporter (Outlook) ───────────────────────────────────────────────
const transporter = nodemailer.createTransport({
  host: 'smtp-mail.outlook.com',
  port: 587,
  secure: false,
  auth: { user: SMTP_USER, pass: SMTP_PASS },
  tls: { ciphers: 'SSLv3' }
});

// Verify SMTP on startup (non-fatal)
transporter.verify().then(() => {
  console.log('✓ Outlook SMTP ready');
}).catch(err => {
  console.warn('⚠ SMTP not configured yet — emails disabled:', err.message);
});

// ── Email helpers ─────────────────────────────────────────────────────────────
function baseStyle() {
  return `
    font-family: 'Helvetica Neue', Arial, sans-serif;
    font-size: 15px;
    color: #1A1916;
    line-height: 1.6;
  `;
}

async function sendEmail({ to, subject, html }) {
  try {
    await transporter.sendMail({
      from: `"Portal Magnusson" <${SMTP_USER}>`,
      to, subject, html
    });
    console.log(`Email sent → ${to}: ${subject}`);
  } catch (err) {
    // Non-fatal — log but don't break the request
    console.error(`Email failed → ${to}:`, err.message);
  }
}

// 1. Notify admin when a new submission arrives
async function notifyAdminNewSubmission(s) {
  const files = [s.pdf_file && 'PDF', s.xml_file && 'XML'].filter(Boolean).join(' + ');
  await sendEmail({
    to: ADMIN_EMAIL,
    subject: `[Nuevo envío] ${s.company} — ${s.id}`,
    html: `
      <div style="${baseStyle()} max-width:560px; margin:0 auto;">
        <div style="background:#1A1916; padding:20px 28px; border-radius:10px 10px 0 0;">
          <p style="color:#fff; font-size:13px; margin:0; letter-spacing:0.05em;">MAGNUSSON · PORTAL DE PROVEEDORES</p>
        </div>
        <div style="background:#ffffff; border:1px solid #E2E0DA; border-top:none; padding:28px; border-radius:0 0 10px 10px;">
          <h2 style="margin:0 0 4px; font-size:20px; font-weight:600;">Nuevo envío de documentos</h2>
          <p style="color:#7A7870; margin:0 0 24px; font-size:13px;">Folio: <strong style="color:#1A1916; font-family:monospace;">${s.id}</strong></p>

          <table style="width:100%; border-collapse:collapse; font-size:14px;">
            <tr><td style="padding:8px 0; border-bottom:1px solid #F0EEE8; color:#7A7870; width:140px;">Empresa</td><td style="padding:8px 0; border-bottom:1px solid #F0EEE8; font-weight:500;">${s.company}</td></tr>
            <tr><td style="padding:8px 0; border-bottom:1px solid #F0EEE8; color:#7A7870;">RFC</td><td style="padding:8px 0; border-bottom:1px solid #F0EEE8; font-family:monospace;">${s.rfc}</td></tr>
            <tr><td style="padding:8px 0; border-bottom:1px solid #F0EEE8; color:#7A7870;">Correo</td><td style="padding:8px 0; border-bottom:1px solid #F0EEE8;">${s.email}</td></tr>
            <tr><td style="padding:8px 0; border-bottom:1px solid #F0EEE8; color:#7A7870;">Referencia</td><td style="padding:8px 0; border-bottom:1px solid #F0EEE8;">${s.ref || '—'}</td></tr>
            <tr><td style="padding:8px 0; border-bottom:1px solid #F0EEE8; color:#7A7870;">Archivos</td><td style="padding:8px 0; border-bottom:1px solid #F0EEE8;">${files}</td></tr>
            <tr><td style="padding:8px 0; color:#7A7870;">Fecha</td><td style="padding:8px 0;">${s.created_at}</td></tr>
          </table>

          ${s.notes ? `<div style="margin-top:20px; padding:12px 16px; background:#F5F4F0; border-radius:7px; font-size:13px; color:#7A7870;"><strong style="color:#1A1916;">Notas del proveedor:</strong><br>${s.notes}</div>` : ''}

          <div style="margin-top:28px;">
            <a href="${PORTAL_URL}/admin" style="display:inline-block; background:#1A1916; color:#fff; padding:11px 22px; border-radius:7px; text-decoration:none; font-size:14px; font-weight:500;">Revisar en el panel →</a>
          </div>
        </div>
        <p style="text-align:center; font-size:11px; color:#7A7870; margin-top:16px;">Magnusson Coke &amp; Minerals S. de R.L. de C.V.</p>
      </div>
    `
  });
}

// 2. Confirm receipt to supplier
async function notifySupplierReceived(s) {
  await sendEmail({
    to: s.email,
    subject: `Documentos recibidos — Folio ${s.id}`,
    html: `
      <div style="${baseStyle()} max-width:560px; margin:0 auto;">
        <div style="background:#1A1916; padding:20px 28px; border-radius:10px 10px 0 0;">
          <p style="color:#fff; font-size:13px; margin:0; letter-spacing:0.05em;">MAGNUSSON · PORTAL DE PROVEEDORES</p>
        </div>
        <div style="background:#ffffff; border:1px solid #E2E0DA; border-top:none; padding:28px; border-radius:0 0 10px 10px;">
          <h2 style="margin:0 0 8px; font-size:20px; font-weight:600;">Documentos recibidos ✓</h2>
          <p style="color:#7A7870; margin:0 0 24px; font-size:14px;">Hemos recibido correctamente tus documentos. Los revisaremos y te notificaremos cuando haya una actualización.</p>

          <div style="background:#F5F4F0; border-radius:8px; padding:16px 20px; margin-bottom:24px;">
            <p style="margin:0 0 4px; font-size:12px; color:#7A7870; text-transform:uppercase; letter-spacing:0.05em;">Número de folio</p>
            <p style="margin:0; font-size:18px; font-weight:600; font-family:monospace;">${s.id}</p>
            <p style="margin:4px 0 0; font-size:12px; color:#7A7870;">Guarda este número para dar seguimiento a tu envío.</p>
          </div>

          <table style="width:100%; border-collapse:collapse; font-size:14px;">
            <tr><td style="padding:7px 0; border-bottom:1px solid #F0EEE8; color:#7A7870; width:140px;">Empresa</td><td style="padding:7px 0; border-bottom:1px solid #F0EEE8;">${s.company}</td></tr>
            <tr><td style="padding:7px 0; border-bottom:1px solid #F0EEE8; color:#7A7870;">Referencia</td><td style="padding:7px 0; border-bottom:1px solid #F0EEE8;">${s.ref || '—'}</td></tr>
            <tr><td style="padding:7px 0; color:#7A7870;">Fecha</td><td style="padding:7px 0;">${s.created_at}</td></tr>
          </table>

          <div style="margin-top:28px;">
            <a href="${PORTAL_URL}/" style="display:inline-block; background:#1A1916; color:#fff; padding:11px 22px; border-radius:7px; text-decoration:none; font-size:14px; font-weight:500;">Consultar estado →</a>
          </div>
        </div>
        <p style="text-align:center; font-size:11px; color:#7A7870; margin-top:16px;">Magnusson Coke &amp; Minerals S. de R.L. de C.V.</p>
      </div>
    `
  });
}

// 3. Notify supplier when status changes
async function notifySupplierStatusChange(s) {
  const statusInfo = {
    review:   { label: 'En revisión',  color: '#185FA5', bg: '#E6F1FB', icon: '🔍', msg: 'Tus documentos están siendo revisados por nuestro equipo. Te notificaremos cuando tengamos una resolución.' },
    approved: { label: 'Aprobado',     color: '#27500A', bg: '#EAF3DE', icon: '✅', msg: 'Tus documentos han sido revisados y aprobados correctamente. No se requiere ninguna acción adicional de tu parte.' },
    rejected: { label: 'Rechazado',    color: '#791F1F', bg: '#FCEBEB', icon: '❌', msg: 'Tus documentos no pudieron ser aprobados. Por favor revisa las notas a continuación y vuelve a enviar la documentación corregida.' },
  };
  const info = statusInfo[s.status];
  if (!info) return; // don't email on 'pending'

  await sendEmail({
    to: s.email,
    subject: `Actualización de tu envío ${s.id} — ${info.label}`,
    html: `
      <div style="${baseStyle()} max-width:560px; margin:0 auto;">
        <div style="background:#1A1916; padding:20px 28px; border-radius:10px 10px 0 0;">
          <p style="color:#fff; font-size:13px; margin:0; letter-spacing:0.05em;">MAGNUSSON · PORTAL DE PROVEEDORES</p>
        </div>
        <div style="background:#ffffff; border:1px solid #E2E0DA; border-top:none; padding:28px; border-radius:0 0 10px 10px;">
          <div style="display:inline-block; background:${info.bg}; color:${info.color}; padding:6px 14px; border-radius:20px; font-size:13px; font-weight:600; margin-bottom:20px;">${info.icon} ${info.label}</div>
          <h2 style="margin:0 0 8px; font-size:20px; font-weight:600;">Actualización de tu envío</h2>
          <p style="color:#7A7870; font-size:14px; margin:0 0 24px;">${info.msg}</p>

          ${s.review_note ? `
          <div style="background:#FAEEDA; border-left:3px solid #BA7517; padding:12px 16px; border-radius:0 7px 7px 0; margin-bottom:24px; font-size:13px;">
            <strong style="color:#633806;">Nota de Magnusson:</strong><br>
            <span style="color:#633806;">${s.review_note}</span>
          </div>` : ''}

          <table style="width:100%; border-collapse:collapse; font-size:14px;">
            <tr><td style="padding:7px 0; border-bottom:1px solid #F0EEE8; color:#7A7870; width:140px;">Folio</td><td style="padding:7px 0; border-bottom:1px solid #F0EEE8; font-family:monospace;">${s.id}</td></tr>
            <tr><td style="padding:7px 0; border-bottom:1px solid #F0EEE8; color:#7A7870;">Empresa</td><td style="padding:7px 0; border-bottom:1px solid #F0EEE8;">${s.company}</td></tr>
            <tr><td style="padding:7px 0; color:#7A7870;">Referencia</td><td style="padding:7px 0;">${s.ref || '—'}</td></tr>
          </table>

          <div style="margin-top:28px;">
            <a href="${PORTAL_URL}/" style="display:inline-block; background:#1A1916; color:#fff; padding:11px 22px; border-radius:7px; text-decoration:none; font-size:14px; font-weight:500;">Ver estado →</a>
          </div>
        </div>
        <p style="text-align:center; font-size:11px; color:#7A7870; margin-top:16px;">Magnusson Coke &amp; Minerals S. de R.L. de C.V.</p>
      </div>
    `
  });
}

// ── Database ──────────────────────────────────────────────────────────────────
const adapter = new JSONFile(path.join(__dirname, 'db.json'));
const db = new Low(adapter, { submissions: [] });
await db.read();

// ── File storage ──────────────────────────────────────────────────────────────
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    if (!req.submissionId) req.submissionId = 'SUB-' + Date.now() + '-' + randomBytes(3).toString('hex').toUpperCase();
    const dir = path.join(UPLOAD_DIR, req.submissionId);
    fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    cb(null, file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_'));
  }
});
const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    (ext === '.pdf' || ext === '.xml') ? cb(null, true) : cb(new Error('Only PDF and XML files are accepted'));
  },
  limits: { fileSize: 20 * 1024 * 1024 }
});

// ── CFDI XML Validator ────────────────────────────────────────────────────────
function validateCFDI(xmlContent) {
  const errors = [];
  const warnings = [];
  const data = {};

  // ── 1. Version check ──────────────────────────────────────────────────────
  const versionMatch = xmlContent.match(/Version="([^"]+)"/);
  const version = versionMatch?.[1];
  if (!version) {
    errors.push('No se encontró el atributo Version en el Comprobante.');
  } else if (!['4.0', '3.3'].includes(version)) {
    errors.push(`Versión de CFDI no soportada: ${version}. Se requiere 4.0 o 3.3.`);
  } else {
    data.version = version;
  }

  // ── 2. Required root node ─────────────────────────────────────────────────
  if (!xmlContent.includes('cfdi:Comprobante') && !xmlContent.includes('Comprobante')) {
    errors.push('El archivo no contiene el nodo Comprobante. No es un CFDI válido.');
  }

  // ── 3. TipoDeComprobante ──────────────────────────────────────────────────
  const tipoMatch = xmlContent.match(/TipoDeComprobante="([^"]+)"/);
  const tipo = tipoMatch?.[1];
  if (!tipo) {
    errors.push('Falta el atributo TipoDeComprobante.');
  } else {
    const tipoLabels = { I: 'Ingreso', E: 'Egreso', T: 'Traslado', P: 'Pago', N: 'Nómina' };
    data.tipo = tipoLabels[tipo] || tipo;
    if (!['I', 'P', 'E'].includes(tipo)) {
      warnings.push(`Tipo de comprobante: ${data.tipo}. Se esperaba Ingreso (I) o Pago (P).`);
    }
  }

  // ── 4. Emisor RFC ─────────────────────────────────────────────────────────
  const emisorMatch = xmlContent.match(/cfdi:Emisor[^>]*Rfc="([^"]+)"/i) ||
                      xmlContent.match(/Emisor[^>]*Rfc="([^"]+)"/i);
  const emisorRfc = emisorMatch?.[1];
  if (!emisorRfc) {
    errors.push('No se encontró el RFC del Emisor.');
  } else {
    const rfcRegex = /^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/;
    if (!rfcRegex.test(emisorRfc)) {
      errors.push(`RFC del Emisor con formato inválido: ${emisorRfc}`);
    } else {
      data.emisorRfc = emisorRfc;
    }
  }

  // ── 5. Emisor Nombre ──────────────────────────────────────────────────────
  const emisorNombreMatch = xmlContent.match(/cfdi:Emisor[^>]*Nombre="([^"]+)"/i) ||
                             xmlContent.match(/Emisor[^>]*Nombre="([^"]+)"/i);
  data.emisorNombre = emisorNombreMatch?.[1] || null;

  // ── 6. Receptor RFC ───────────────────────────────────────────────────────
  const receptorMatch = xmlContent.match(/cfdi:Receptor[^>]*Rfc="([^"]+)"/i) ||
                        xmlContent.match(/Receptor[^>]*Rfc="([^"]+)"/i);
  const receptorRfc = receptorMatch?.[1];
  if (!receptorRfc) {
    errors.push('No se encontró el RFC del Receptor.');
  } else {
    data.receptorRfc = receptorRfc;
  }

  // ── 7. Receptor Nombre ────────────────────────────────────────────────────
  const receptorNombreMatch = xmlContent.match(/cfdi:Receptor[^>]*Nombre="([^"]+)"/i) ||
                               xmlContent.match(/Receptor[^>]*Nombre="([^"]+)"/i);
  data.receptorNombre = receptorNombreMatch?.[1] || null;

  // ── 8. Total ──────────────────────────────────────────────────────────────
  const totalMatch = xmlContent.match(/\bTotal="([^"]+)"/);
  const total = totalMatch?.[1];
  if (!total) {
    errors.push('No se encontró el atributo Total.');
  } else if (isNaN(parseFloat(total))) {
    errors.push(`Total no es un número válido: ${total}`);
  } else {
    data.total = parseFloat(total).toLocaleString('es-MX', { style: 'currency', currency: 'MXN' });
  }

  // ── 9. Moneda ─────────────────────────────────────────────────────────────
  const monedaMatch = xmlContent.match(/Moneda="([^"]+)"/);
  data.moneda = monedaMatch?.[1] || null;

  // ── 10. Fecha ─────────────────────────────────────────────────────────────
  const fechaMatch = xmlContent.match(/\bFecha="([^"]+)"/);
  data.fecha = fechaMatch?.[1] || null;

  // ── 11. Folio fiscal (UUID del timbre SAT) ────────────────────────────────
  const uuidMatch = xmlContent.match(/UUID="([^"]+)"/i);
  const uuid = uuidMatch?.[1];
  if (!uuid) {
    errors.push('No se encontró el UUID del Timbre Fiscal Digital. El CFDI no tiene sello del SAT.');
  } else {
    const uuidRegex = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
    if (!uuidRegex.test(uuid)) {
      errors.push(`UUID del timbre con formato inválido: ${uuid}`);
    } else {
      data.uuid = uuid.toUpperCase();
    }
  }

  // ── 12. NoCertificadoSAT ──────────────────────────────────────────────────
  const noCertSATMatch = xmlContent.match(/NoCertificadoSAT="([^"]+)"/i);
  if (!noCertSATMatch) {
    errors.push('No se encontró NoCertificadoSAT en el Timbre Fiscal Digital.');
  } else {
    data.noCertSAT = noCertSATMatch[1];
  }

  // ── 13. Conceptos ─────────────────────────────────────────────────────────
  if (!xmlContent.includes('cfdi:Concepto') && !xmlContent.includes('<Concepto')) {
    errors.push('No se encontraron Conceptos en el CFDI.');
  }

  const valid = errors.length === 0;
  return { valid, errors, warnings, data };
}

// ── Middleware ─────────────────────────────────────────────────────────────────
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// ── Supplier routes ────────────────────────────────────────────────────────────
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

// Standalone XML validation endpoint (used by frontend before full submit)
app.post('/api/validate-xml', upload.fields([{ name: 'xml', maxCount: 1 }]), (req, res) => {
  try {
    const xmlFile = req.files?.xml?.[0];
    if (!xmlFile) return res.status(400).json({ error: 'No XML file provided' });
    const content = fs.readFileSync(xmlFile.path, 'utf8');
    // Clean up temp file
    fs.unlinkSync(xmlFile.path);
    try { fs.rmdirSync(path.dirname(xmlFile.path)); } catch(_) {}
    const result = validateCFDI(content);
    res.json(result);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al procesar el XML' });
  }
});

app.post('/api/submit', upload.fields([{ name: 'pdf', maxCount: 1 }, { name: 'xml', maxCount: 1 }]), async (req, res) => {
  try {
    const { company, rfc, email, ref, doc_type, notes } = req.body;
    if (!company || !rfc || !email) return res.status(400).json({ error: 'Missing required fields' });

    const pdfFile = req.files?.pdf?.[0]?.filename || null;
    const xmlFile = req.files?.xml?.[0] || null;
    if (doc_type !== 'xml' && !pdfFile) return res.status(400).json({ error: 'PDF file required' });
    if (doc_type !== 'pdf' && !xmlFile) return res.status(400).json({ error: 'XML file required' });

    // ── Validate CFDI if XML was uploaded ──────────────────────────────────
    let cfdiData = null;
    let cfdiWarnings = [];
    if (xmlFile) {
      const xmlContent = fs.readFileSync(xmlFile.path, 'utf8');
      const validation = validateCFDI(xmlContent);
      if (!validation.valid) {
        // Delete uploaded files and reject
        try { fs.rmSync(path.join(UPLOAD_DIR, req.submissionId), { recursive: true }); } catch(_) {}
        return res.status(422).json({
          error: 'El XML no es un CFDI válido.',
          cfdi_errors: validation.errors,
          cfdi_warnings: validation.warnings
        });
      }
      cfdiData = validation.data;
      cfdiWarnings = validation.warnings;
    }

    const submission = {
      id: req.submissionId,
      company, rfc, email,
      ref: ref || '',
      doc_type: doc_type || 'both',
      pdf_file: pdfFile,
      xml_file: xmlFile?.filename || null,
      notes: notes || '',
      status: 'pending',
      review_note: '',
      cfdi: cfdiData,
      cfdi_warnings: cfdiWarnings,
      created_at: new Date().toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' })
    };

    db.data.submissions.unshift(submission);
    await db.write();

    // Respond immediately, then send emails async
    res.json({ success: true, id: submission.id, cfdi: cfdiData, cfdi_warnings: cfdiWarnings });
    notifyAdminNewSubmission(submission);
    notifySupplierReceived(submission);

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.get('/api/status', async (req, res) => {
  await db.read();
  const { id, email } = req.query;
  if (!id && !email) return res.status(400).json({ error: 'Provide id or email' });
  const rows = id
    ? db.data.submissions.filter(s => s.id === id)
    : db.data.submissions.filter(s => s.email === email);
  res.json(rows.map(r => ({
    id: r.id, company: r.company, status: r.status, review_note: r.review_note,
    created_at: r.created_at, ref: r.ref, pdf: !!r.pdf_file, xml: !!r.xml_file
  })));
});

// ── Admin routes ──────────────────────────────────────────────────────────────
const adminAuth = basicAuth({ users: { [ADMIN_USER]: ADMIN_PASS }, challenge: true, realm: 'Magnusson Admin' });

app.get('/admin', adminAuth, (req, res) => res.sendFile(path.join(__dirname, 'public', 'admin.html')));

app.get('/api/admin/submissions', adminAuth, async (req, res) => {
  await db.read();
  const { status, search } = req.query;
  let rows = db.data.submissions;
  if (status) rows = rows.filter(r => r.status === status);
  if (search) {
    const s = search.toLowerCase();
    rows = rows.filter(r => [r.company, r.rfc, r.ref, r.id].some(f => (f || '').toLowerCase().includes(s)));
  }
  res.json(rows);
});

app.patch('/api/admin/submissions/:id', adminAuth, async (req, res) => {
  await db.read();
  const { status, review_note } = req.body;
  const valid = ['pending', 'review', 'approved', 'rejected'];
  if (!valid.includes(status)) return res.status(400).json({ error: 'Invalid status' });
  const s = db.data.submissions.find(r => r.id === req.params.id);
  if (!s) return res.status(404).json({ error: 'Not found' });
  s.status = status;
  s.review_note = review_note || '';
  await db.write();

  // Notify supplier of status change
  res.json({ success: true });
  notifySupplierStatusChange(s);
});

app.get('/api/admin/download/:id/:type', adminAuth, (req, res) => {
  const row = db.data.submissions.find(r => r.id === req.params.id);
  if (!row) return res.status(404).json({ error: 'Not found' });
  const fname = req.params.type === 'pdf' ? row.pdf_file : row.xml_file;
  if (!fname) return res.status(404).json({ error: 'File not found' });
  res.download(path.join(UPLOAD_DIR, row.id, fname));
});

app.get('/api/admin/stats', adminAuth, async (req, res) => {
  await db.read();
  const s = db.data.submissions;
  res.json({
    total:    s.length,
    pending:  s.filter(r => r.status === 'pending' || r.status === 'review').length,
    approved: s.filter(r => r.status === 'approved').length,
    rejected: s.filter(r => r.status === 'rejected').length
  });
});

app.listen(PORT, () => console.log(`Supplier portal running at http://localhost:${PORT}`));
