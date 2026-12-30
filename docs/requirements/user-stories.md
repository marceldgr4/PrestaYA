# Historias de Usuario — PrestaYA

> **Código:** `DOC-PRESTAYA-HU-01`  
> **Versión:** `1.0.0`  
> **Audiencia:** Producto, Desarrollo, QA y personas que trabajan por primera vez con Historias de Usuario.  
> **Documentos base:** [`requirements.md`](./requirements.md) y [`module-progress.md`](../development/module-progress.md).

---

## Guía rápida: ¿Cómo leer una Historia de Usuario?

Si nunca has trabajado con Historias de Usuario, piensa en cada historia como una **necesidad real de una persona** que usa el sistema, escrita de forma simple:

1. **Título y Prioridad:**
   - **`P0` (Crítica):** Sin esto el sistema no puede salir ni operar.
   - **`P1` (Alta):** Parte central del negocio (solicitudes, contratos, desembolsos, pagos).
   - **`P2` (Media):** Complementos importantes (notificaciones automáticas, reportes, PQR).
2. **Estructura de la historia:**
   - **Como** `<tipo de usuario>` (ej. Solicitante, Administrador)
   - **Quiero** `<qué necesito hacer>`
   - **Para** `<para qué me sirve / qué beneficio obtengo>`
3. **Criterios de Aceptación (`Dado / Cuando / Entonces`):**  
   Son las **reglas de prueba** para saber cuándo la historia está terminada:
   - **Dado** un contexto inicial...
   - **Cuando** el usuario hace una acción...
   - **Entonces** el sistema debe responder de cierta forma.

---

## Épica 1: Registro, Acceso y Seguridad (`auth`)

### `HU-01`: Registro y verificación de cuenta con código OTP
- **Prioridad:** `P0` | **Módulo:** `auth` | **Requisito:** `RF-001`, `RNF-05`
- **Historia:**  
  **Como** nuevo usuario interesado en un préstamo,  
  **Quiero** registrarme con mi correo, teléfono y contraseña, y confirmar mi cuenta con un código de 6 dígitos (OTP),  
  **Para** poder acceder de forma segura a PrestaYA sin que alguien más use mis datos.
- **Criterios de Aceptación:**
  1. **Dado** que ingreso correo, teléfono (`+57...`) y contraseña de al menos 10 caracteres, **cuando** envío el formulario, **entonces** el sistema crea mi cuenta en estado `VERIFICACION_PENDIENTE` con rol `USUARIO` (nunca `ADMINISTRADOR`).
  2. **Dado** que recibí el código OTP de 6 dígitos, **cuando** lo ingreso antes de 10 minutos, **entonces** mi cuenta pasa a estado `ACTIVO`.
  3. **Dado** que ingreso un OTP incorrecto 5 veces seguidas, **cuando** intento nuevamente, **entonces** el sistema bloquea ese código y me pide generar uno nuevo.

---

### `HU-02`: Inicio de sesión y renovación segura de sesión
- **Prioridad:** `P0` | **Módulo:** `auth` | **Requisito:** `RF-001`, `RNF-05`
- **Historia:**  
  **Como** usuario registrado con cuenta activa,  
  **Quiero** iniciar sesión con mi correo y contraseña, y mantener mi sesión activa sin volver a escribir la clave cada 15 minutos,  
  **Para** usar la aplicación de forma fluida y segura.
- **Criterios de Aceptación:**
  1. **Dado** que mi cuenta está `ACTIVO` y mis credenciales son correctas, **cuando** inicio sesión, **entonces** recibo un *Access Token* (15 min) y un *Refresh Token* rotativo (7 días).
  2. **Dado** que mi *Access Token* expiró, **cuando** la app llama a `/refresh`, **entonces** el sistema revoca el *Refresh Token* anterior y entrega uno nuevo.
  3. **Dado** que cierro sesión (`/logout`), **cuando** alguien intenta reutilizar el *Refresh Token* anterior, **entonces** el sistema rechaza la petición con error `401`.

---

### `HU-03`: Verificación en dos pasos (MFA) obligatoria para Administradores
- **Prioridad:** `P0` | **Módulo:** `auth` | **Requisito:** `RNF-05`
- **Historia:**  
  **Como** administrador de PrestaYA,  
  **Quiero** validar mi acceso con un código temporal de Google Authenticator / Authy (TOTP),  
  **Para** proteger las operaciones sensibles (aprobar créditos, desembolsos y pagos) aunque alguien obtenga mi contraseña.
- **Criterios de Aceptación:**
  1. **Dado** que soy `ADMINISTRADOR` y no he verificado mi código MFA, **cuando** intento entrar a una ruta administrativa, **entonces** el sistema bloquea el acceso (`403 Forbidden`).
  2. **Dado** que ingreso el código TOTP válido de 6 dígitos, **cuando** lo verifico en `/mfa/verify`, **entonces** quedo habilitado para operar en el panel administrativo.

---

## Épica 2: Perfil KYC, Destinos de Desembolso y Documentos (`users`, `consents`, `documents`)

### `HU-04`: Completar perfil KYC y aceptar consentimientos legales (Ley 1581)
- **Prioridad:** `P0` | **Módulo:** `users` & `consents` | **Requisito:** `RF-002`, `RF-004`, `RF-005`
- **Historia:**  
  **Como** solicitante,  
  **Quiero** registrar mis datos personales (nombre, tipo y número de documento, dirección) y aceptar la política de privacidad, tratamiento de datos (Ley 1581/2012) y términos,  
  **Para** cumplir los requisitos legales antes de pedir un préstamo.
- **Criterios de Aceptación:**
  1. **Dado** que guardo mi número de documento, **cuando** consulto mi perfil, **entonces** el sistema nunca muestra el número completo sino enmascarado (ej. `****1234`).
  2. **Dado** que otro usuario ya registró ese mismo número de documento, **cuando** intento guardarlo, **entonces** el sistema lo rechaza (`409 Conflict`).
  3. **Dado** que me falta aceptar alguno de los 3 consentimientos obligatorios, **cuando** intente radicar una solicitud, **entonces** el sistema no me dejará continuar.

---

### `HU-05`: Registrar cuenta bancaria o billetera para recibir el dinero
- **Prioridad:** `P0` | **Módulo:** `users` | **Requisito:** `RF-004`
- **Historia:**  
  **Como** solicitante,  
  **Quiero** registrar mi cuenta bancaria, Nequi, Daviplata o llave Bre-B a mi nombre,  
  **Para** indicar a dónde quiero que PrestaYA me envíe el dinero si aprueban mi préstamo.
- **Criterios de Aceptación:**
  1. **Dado** que registro un destino de desembolso, **cuando** se guarda, **entonces** el número de cuenta se cifra en base de datos y en la lista solo se muestra enmascarado.
  2. **Dado** que marco un destino como predeterminado (`isDefault: true`), **cuando** se guarda, **entonces** los destinos anteriores dejan de ser predeterminados.

---

### `HU-06`: Subir documentos de identidad y soporte de domicilio
- **Prioridad:** `P0` | **Módulo:** `documents` | **Requisito:** `RF-003`, `RN-10`
- **Historia:**  
  **Como** solicitante,  
  **Quiero** subir fotos o PDF de mi cédula (frente y respaldo) y un recibo público,  
  **Para** que el equipo de PrestaYA verifique mi identidad.
- **Criterios de Aceptación:**
  1. **Dado** que subo un archivo JPG, PNG o PDF de máximo 5 MB, **cuando** se procesa, **entonces** el sistema verifica los *magic bytes* reales del archivo, calcula su huella `SHA-256` y lo guarda en almacenamiento privado (S3/MinIO) en estado `PENDIENTE`.
  2. **Dado** que alguien renombra un archivo `.exe` a `.jpg` e intenta subirlo, **cuando** el servidor revisa los *magic bytes*, **entonces** lo rechaza (`400 Bad Request`).
  3. **Dado** que un usuario intenta descargar el documento de otra persona, **cuando** solicita el enlace de descarga, **entonces** el sistema lo bloquea (`403 Forbidden`).

---

## Épica 3: Simulador de Crédito y Políticas de Tasa (`rates`, `simulator`)

### `HU-07`: Simular un préstamo con cálculo transparente en COP
- **Prioridad:** `P0` | **Módulo:** `rates` & `simulator` | **Requisito:** `RF-006`, `RF-007`, `RN-03`, `RN-04`, `RN-09`
- **Historia:**  
  **Como** visitante o usuario,  
  **Quiero** ingresar el monto que necesito, el número de cuotas y la frecuencia (semanal, quincenal o mensual),  
  **Para** ver cuánto pagaré en cada cuota y el total de intereses antes de solicitar el crédito.
- **Criterios de Aceptación:**
  1. **Dado** que envío monto, plazo y frecuencia a `/api/v1/simulator`, **cuando** existe una política de tasa activa, **entonces** el sistema calcula la tabla de amortización en pesos colombianos (`COP`, sin decimales usando `Decimal.js`) y devuelve un `quoteId` válido por 24 horas.
  2. **Dado** que la tasa configurada supera el tope legal de usura vigente, **cuando** se intenta simular, **entonces** el sistema bloquea la operación.

---

## Épica 4: Solicitudes de Crédito y Decisión Administrativa (`applications`)

### `HU-08`: Radicar una solicitud de préstamo sin duplicados
- **Prioridad:** `P1` | **Módulo:** `applications` | **Requisito:** `RF-008`, `RN-02`
- **Historia:**  
  **Como** solicitante con KYC completo,  
  **Quiero** convertir mi simulación (`quoteId`) en una solicitud formal de préstamo,  
  **Para** que un administrador la evalúe y me dé respuesta.
- **Criterios de Aceptación:**
  1. **Dado** que tengo KYC, consentimientos y una cotización vigente, **cuando** envío la solicitud con un `Idempotency-Key`, **entonces** se crea en estado `RADICADA`.
  2. **Dado** que mi internet falla y la app reintenta enviar la misma petición con el mismo `Idempotency-Key`, **cuando** llega al servidor, **entonces** no se crea una segunda solicitud.
  3. **Dado** que el monto solicitado supera `COP $500.000`, **cuando** se radica, **entonces** el sistema la marca con revisión prioritaria (`requiresPriorityReview = true`).

---

### `HU-09`: Evaluar y decidir una solicitud (Administrador)
- **Prioridad:** `P1` | **Módulo:** `applications` | **Requisito:** `RF-009`, `RF-010`, `RF-011`
- **Historia:**  
  **Como** administrador,  
  **Quiero** revisar la bandeja de solicitudes, ver el expediente del usuario y aprobar, rechazar o pedir más información con un motivo obligatorio,  
  **Para** controlar el riesgo de cada préstamo y dejar trazabilidad.
- **Criterios de Aceptación:**
  1. **Dado** que soy administrador, **cuando** intento aprobar mi propia solicitud, **entonces** el sistema lo prohíbe.
  2. **Dado** que tomo una decisión (`APROBADA`, `RECHAZADA` o `REQUIERE_INFORMACION`), **cuando** la guardo con un motivo, **entonces** se actualiza el estado y se registra en `application_events` y `audit_logs`.

---

## Épica 5: Contrato Electrónico, Desembolso y Préstamo Activo (`contracts`, `loans`, `disbursements`)

### `HU-10`: Revisar y aceptar el contrato electrónico
- **Prioridad:** `P1` | **Módulo:** `contracts` | **Requisito:** `RF-012`, `RN-06`
- **Historia:**  
  **Como** solicitante con crédito aprobado,  
  **Quiero** leer el PDF de mi contrato/pagaré y aceptarlo electrónicamente,  
  **Para** autorizar que me desembolsen el dinero.
- **Criterios de Aceptación:**
  1. **Dado** que mi solicitud fue `APROBADA`, **cuando** se genera el contrato PDF, **entonces** se guarda en S3 privado con su huella `SHA-256`.
  2. **Dado** que acepto electrónicamente el contrato, **cuando** se confirma mi identidad, **entonces** la solicitud pasa a `LISTA_PARA_DESEMBOLSO`.

---

### `HU-11`: Registrar el desembolso y activar el préstamo
- **Prioridad:** `P1` | **Módulo:** `loans` & `disbursements` | **Requisito:** `RF-013`, `RF-014`, `RF-017`, `RN-05`, `RN-06`
- **Historia:**  
  **Como** administrador,  
  **Quiero** registrar el comprobante y referencia bancaria de la transferencia realizada al cliente,  
  **Para** activar el préstamo y generar su calendario definitivo de cuotas.
- **Criterios de Aceptación:**
  1. **Dado** que la solicitud está en `LISTA_PARA_DESEMBOLSO`, **cuando** registro el desembolso con `Idempotency-Key`, **entonces** en una sola transacción se crea el `Loan` (`ACTIVO`), sus cuotas (`installments`) y la solicitud pasa a `DESEMBOLSADA`.
  2. **Dado** que una cuota vence y pasan los días de gracia, **cuando** corre el proceso diario (`00:05 America/Bogota`), **entonces** se actualiza a `EN_MORA` calculando mora legal sin anatocismo (sin cobrar intereses sobre intereses).

---

## Épica 6: Pagos, Conciliación, Notificaciones y Soporte (`payments`, `notifications`, `reporting`, `support`)

### `HU-12`: Reportar un pago con comprobante y conciliarlo
- **Prioridad:** `P1` | **Módulo:** `payments` | **Requisito:** `RF-015`, `RF-016`, `RN-07`
- **Historia:**  
  **Como** prestatario,  
  **Quiero** subir el comprobante de mi transferencia de pago,  
  **Para** que un administrador lo verifique, lo aplique a mis cuotas y me genere mi recibo.
- **Criterios de Aceptación:**
  1. **Dado** que subo un comprobante de pago, **cuando** se registra, **entonces** queda en estado `EN_REVISION` y el saldo del préstamo **no** cambia todavía.
  2. **Dado** que un administrador concilia el pago, **cuando** lo aprueba, **entonces** el saldo se reduce según el orden de prelación legal, se actualiza la cuota (`PAGADA_PARCIAL` o `PAGADA`) y se genera el recibo PDF.
  3. **Dado** que dos administradores intentan conciliar el mismo pago al mismo tiempo, **cuando** ambos envían la petición, **entonces** solo uno se procesa y el otro recibe rechazo por bloqueo transaccional.

---

### `HU-13`: Recibir notificaciones respetando la Ley 2300 de 2023
- **Prioridad:** `P2` | **Módulo:** `notifications` & `scheduler` | **Requisito:** `RF-018`, `RF-019`
- **Historia:**  
  **Como** usuario,  
  **Quiero** recibir recordatorios de vencimiento y avisos de estado por correo, push y en la app únicamente en horarios permitidos por la ley colombiana,  
  **Para** estar informado sin ser molestado en madrugadas, domingos o festivos.
- **Criterios de Aceptación:**
  1. **Dado** que un recordatorio de cobranza se programa fuera del horario permitido por la **Ley 2300 de 2023** (L–V 7:00–19:00, Sáb 8:00–15:00, nunca domingos ni festivos), **cuando** el scheduler lo evalúa, **entonces** pospone el envío al siguiente horario hábil.

---

### `HU-14`: Consultar indicadores ejecutivos y exportar reportes (Administrador)
- **Prioridad:** `P2` | **Módulo:** `reporting` | **Requisito:** `RF-020`..`RF-023`
- **Historia:**  
  **Como** administrador,  
  **Quiero** ver un tablero con cartera vigente, mora, recaudo y exportar reportes en CSV/XLSX/PDF,  
  **Para** hacer seguimiento financiero del negocio con trazabilidad.
- **Criterios de Aceptación:**
  1. **Dado** que consulto el dashboard o exporto un reporte, **cuando** se genera, **entonces** los datos sensibles van enmascarados y cada exportación queda registrada en `audit_logs`.

---

### `HU-15`: Radicar PQR, solicitudes de Hábeas Data o disputas de pago
- **Prioridad:** `P2` | **Módulo:** `support` | **Requisito:** `RF-024`, `RF-025`
- **Historia:**  
  **Como** usuario,  
  **Quiero** crear un ticket de PQR o disputa de pago y ver su estado de respuesta,  
  **Para** resolver cualquier inconformidad o ejercer mis derechos de Hábeas Data.
- **Criterios de Aceptación:**
  1. **Dado** que radico un caso PQR, **cuando** se guarda, **entonces** recibe un número de radicado, fecha límite de respuesta (SLA) y puedo consultar su estado en la app.

---

### `HU-16`: Consultar historial crediticio y de comportamiento completo
- **Prioridad:** `P1` | **Módulo:** `user-history` | **Requisito:** `RF-022` (ampliado)
- **Historia:**  
  **Como** usuario o administrador,  
  **Quiero** consultar un historial completo con el resumen de comportamiento crediticio y la línea de tiempo con fechas (solicitudes realizadas, aprobaciones/rechazos, contratos aceptados, desembolsos y pagos reportados o conciliados),  
  **Para** conocer el desempeño de pagos y la trazabilidad completa de cada cliente sin exponer datos de terceros.
- **Criterios de Aceptación:**
  1. **Dado** que soy un `USUARIO` autenticado, **cuando** consulto `/api/v1/history/me`, **entonces** veo únicamente mi resumen (total de solicitudes, aprobadas, rechazadas, total desembolsado, saldo actual y total pagado) y mi línea de tiempo con fechas.
  2. **Dado** que soy un `USUARIO`, **cuando** intento consultar el historial de otro usuario, **entonces** el sistema bloquea el acceso (`403 Forbidden`).
  3. **Dado** que soy un `ADMINISTRADOR` con MFA verificado, **cuando** consulto `/api/v1/history/admin/users/:userId`, **entonces** veo el historial completo de ese usuario (con datos sensibles enmascarados) y la consulta queda registrada en `audit_logs`.
