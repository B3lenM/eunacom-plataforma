/* ══════════════════════════════════════════════════════════════
   email-config.js · Envío de correos con EmailJS (gratis)
   ------------------------------------------------------------------
   Cómo conseguir las 3 claves (5 minutos, sin tarjeta):
     1. https://www.emailjs.com → Sign Up (plan gratis: 200 correos/mes)
     2. Email Services → Add Service → conecta tu Gmail → copia el SERVICE_ID
     3. Email Templates → Create New Template → copia el TEMPLATE_ID
     4. Account → General → copia tu PUBLIC KEY
   ══════════════════════════════════════════════════════════════ */
window.EMAILJS_CONFIG = {
  PUBLIC_KEY: 'PEGA_TU_PUBLIC_KEY',
  SERVICE_ID: 'PEGA_TU_SERVICE_ID',
  TEMPLATE_ID: 'PEGA_TU_TEMPLATE_ID',      // plantilla «nueva solicitud de acceso» (aviso a la administradora)
  TEMPLATE_ID_CODIGO: 'PEGA_TU_TEMPLATE_CODIGO', // opcional: plantilla «tu código de acceso» (aviso al alumno)
  URL_PLATAFORMA: '',                      // opcional: si lo dejas vacío se usa la URL actual
};

/* Variables disponibles en las plantillas de EmailJS
   (nómbralas igual en el panel de EmailJS; usa {{ }} en el asunto y el cuerpo):

   Plantilla «solicitud»  → aviso a la ADMINISTRADORA
     {{nombre}}        Nombre completo del solicitante
     {{email}}         Correo del solicitante
     {{fecha}}         Fecha y hora de la solicitud
     {{panel_url}}     Link directo al panel de aprobación de la web
     {{plataforma}}    URL de la plataforma

   Plantilla «código»     → aviso al ALUMNO (opcional)
     {{nombre}}   {{email}}   {{codigo}}   {{plataforma}}

   Recordatorio: en EmailJS → Account → Security deja activado
   «Allow EmailJS API for non-browser applications» NO es necesario;
   basta con tener la Public Key y el dominio configurado.
   ══════════════════════════════════════════════════════════════ */
