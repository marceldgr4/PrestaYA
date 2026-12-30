/**
 * Enums centrales del dominio de negocio PrestaYA.
 * Fuente única homologada con DOC-PRESTAYA-01 (RF/RN) y schema.prisma.
 */

/** Roles del sistema para control de acceso RBAC */
export enum UserRole {
  USUARIO = 'USUARIO',
  ADMINISTRADOR = 'ADMINISTRADOR',
}

/** Estados de acceso de la cuenta de usuario (separados del estado de cartera) */
export enum AccountStatus {
  VERIFICACION_PENDIENTE = 'VERIFICACION_PENDIENTE',
  ACTIVO = 'ACTIVO',
  SUSPENDIDO = 'SUSPENDIDO',
  BLOQUEADO = 'BLOQUEADO',
}

/** Tipos de documento de identidad reconocidos en Colombia */
export enum DocumentType {
  CC = 'CC',
  CE = 'CE',
  PASAPORTE = 'PASAPORTE',
  PEP = 'PEP',
  PPT = 'PPT',
}

/** Canales o destinos de desembolso soportados */
export enum PayoutDestinationType {
  CUENTA_BANCARIA = 'CUENTA_BANCARIA',
  LLAVE = 'LLAVE',
  NEQUI = 'NEQUI',
  DAVIPLATA = 'DAVIPLATA',
}

/** Consentimientos legales obligatorios (Ley 1581 de 2012) */
export enum ConsentType {
  PRIVACY_POLICY = 'PRIVACY_POLICY',
  DATA_TREATMENT = 'DATA_TREATMENT',
  TERMS_OF_USE = 'TERMS_OF_USE',
}

/** Categorías de archivos y documentos en almacenamiento privado S3 */
export enum DocumentCategory {
  ID_FRONT = 'ID_FRONT',
  ID_BACK = 'ID_BACK',
  UTILITY_BILL = 'UTILITY_BILL',
  DISBURSEMENT_PROOF = 'DISBURSEMENT_PROOF',
  PAYMENT_PROOF = 'PAYMENT_PROOF',
  CONTRACT_PDF = 'CONTRACT_PDF',
}

/** Estado del análisis antimalware de documentos */
export enum DocumentScanStatus {
  PENDING = 'PENDING',
  CLEAN = 'CLEAN',
  INFECTED = 'INFECTED',
  FAILED = 'FAILED',
}

/** Estado de revisión administrativa de documentos KYC */
export enum DocumentReviewStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
}

/** Frecuencia o periodicidad de pago del crédito */
export enum PaymentFrequency {
  SEMANAL = 'SEMANAL',
  QUINCENAL = 'QUINCENAL',
  MENSUAL = 'MENSUAL',
}

/** Métodos de amortización configurables (RN-P02) */
export enum AmortizationMethod {
  FRENCH_FIXED_FEE = 'FRENCH_FIXED_FEE',
  FIXED_PRINCIPAL = 'FIXED_PRINCIPAL',
  SINGLE_PAYMENT = 'SINGLE_PAYMENT',
}

/** Ciclo de vida de una solicitud de préstamo (DOC-PRESTAYA-01 / RN-06) */
export enum ApplicationStatus {
  BORRADOR = 'BORRADOR',
  EN_REVISION = 'EN_REVISION',
  REQUIERE_INFORMACION = 'REQUIERE_INFORMACION',
  APROBADA = 'APROBADA',
  RECHAZADA = 'RECHAZADA',
  EXPIRADA = 'EXPIRADA',
  CANCELADA = 'CANCELADA',
  LISTA_PARA_DESEMBOLSO = 'LISTA_PARA_DESEMBOLSO',
  DESEMBOLSADA = 'DESEMBOLSADA',
}

/** Estado operativo del préstamo (nace únicamente tras confirmar desembolso — RN-06) */
export enum LoanStatus {
  ACTIVO = 'ACTIVO',
  PAGADO = 'PAGADO',
}

/** Clasificación de cartera del préstamo activo */
export enum PortfolioStatus {
  AL_DIA = 'AL_DIA',
  PROXIMO_A_VENCER = 'PROXIMO_A_VENCER',
  EN_MORA = 'EN_MORA',
  REPORTADO = 'REPORTADO',
  PAGADO = 'PAGADO',
}

/** Estado individual de cada cuota del calendario definitivo */
export enum InstallmentStatus {
  PENDIENTE = 'PENDIENTE',
  PAGADA_PARCIAL = 'PAGADA_PARCIAL',
  PAGADA = 'PAGADA',
  VENCIDA = 'VENCIDA',
  PROXIMO_A_VENCER = 'PROXIMO_A_VENCER',
  EN_MORA = 'EN_MORA',
}

/** Estado de comprobante de pago reportado por el prestatario (RN-07) */
export enum PaymentSubmissionStatus {
  EN_REVISION = 'EN_REVISION',
  ACLARACION_SOLICITADA = 'ACLARACION_SOLICITADA',
  CONFIRMADO = 'CONFIRMADO',
  RECHAZADO = 'RECHAZADO',
  APROBADO = 'APROBADO',
}

/** Canales de notificación soportados */
export enum NotificationChannel {
  IN_APP = 'IN_APP',
  EMAIL = 'EMAIL',
  PUSH = 'PUSH',
  SMS = 'SMS',
}

/** Estado de entrega de notificaciones */
export enum NotificationStatus {
  PENDING = 'PENDING',
  SENT = 'SENT',
  FAILED = 'FAILED',
  READ = 'READ',
}

/** Estado de eventos en la tabla Transactional Outbox */
export enum OutboxEventStatus {
  PENDING = 'PENDING',
  PROCESSED = 'PROCESSED',
  FAILED = 'FAILED',
}

/** Categorías de casos de soporte y PQR */
export enum SupportCaseCategory {
  PAYMENT_DISPUTE = 'PAYMENT_DISPUTE',
  DATA_CORRECTION_ARCO = 'DATA_CORRECTION_ARCO',
  FINANCIAL_CLAIM = 'FINANCIAL_CLAIM',
  TECHNICAL_SUPPORT = 'TECHNICAL_SUPPORT',
}

/** Estados de tickets PQR */
export enum SupportCaseStatus {
  ABIERTO = 'ABIERTO',
  EN_GESTION = 'EN_GESTION',
  ESPERANDO_USUARIO = 'ESPERANDO_USUARIO',
  RESUELTO = 'RESUELTO',
  CERRADO = 'CERRADO',
}
