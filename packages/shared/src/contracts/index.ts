import {
  AccountStatus,
  AmortizationMethod,
  ApplicationStatus,
  DocumentCategory,
  DocumentReviewStatus,
  DocumentType,
  InstallmentStatus,
  LoanStatus,
  PaymentFrequency,
  PaymentSubmissionStatus,
  PortfolioStatus,
  UserRole,
} from '../enums/index.js';

/** Carga útil del usuario autenticado en sesión JWT */
export interface AuthUserPayload {
  userId: string;
  email: string;
  role: UserRole;
  accountStatus: AccountStatus;
  mfaVerified?: boolean;
}

/** Respuesta de autenticación y renovación de tokens */
export interface AuthTokensResponse {
  accessToken: string;
  refreshToken: string;
  expiresInSeconds: number;
}

/** Resumen público/enmascarado del perfil del prestatario */
export interface UserProfileSummary {
  userId: string;
  firstName: string;
  lastName: string;
  documentType: DocumentType;
  documentMasked: string;
  city: string;
  department: string;
  kycVerified: boolean;
}

/** Metadatos públicos de documento privado */
export interface DocumentSummary {
  id: string;
  category: DocumentCategory;
  mimeType: string;
  fileSizeBytes: number;
  reviewStatus: DocumentReviewStatus;
  rejectionReason?: string | null;
  uploadedAt: string;
}

/** Parámetros de entrada para simulación de crédito */
export interface LoanSimulationRequest {
  principalAmount: number;
  frequency: PaymentFrequency;
  termCount: number;
}

/** Detalle proyectado de una cuota en la simulación (valores en COP) */
export interface SimulatedInstallment {
  installmentNumber: number;
  dueDate: string; // YYYY-MM-DD (America/Bogota)
  principalFee: string; // Representación decimal exacta en transporte
  interestFee: string;
  totalFee: string;
  remainingBalance: string;
}

/** Resultado completo emitido exclusivamente por el motor financiero del backend */
export interface LoanSimulationResult {
  quoteId: string;
  expiresAt: string;
  principalAmount: string;
  frequency: PaymentFrequency;
  termCount: number;
  amortizationMethod: AmortizationMethod;
  periodicInterestRate: string;
  effectiveAnnualRate: string;
  legalUsuryCapEa: string;
  isWithinLegalLimit: boolean;
  totalInterestAmount: string;
  totalRepaymentAmount: string;
  schedule: SimulatedInstallment[];
}

/** Resumen de solicitud de préstamo */
export interface LoanApplicationSummary {
  id: string;
  radicadoCode: string;
  requestedPrincipal: string;
  frequency: PaymentFrequency;
  termCount: number;
  requiresPriorityReview: boolean;
  status: ApplicationStatus;
  submittedAt: string;
}

/** Resumen de préstamo activo o pagado */
export interface LoanSummary {
  id: string;
  loanCode: string;
  principal: string;
  outstandingPrincipal: string;
  outstandingInterest: string;
  outstandingMora: string;
  status: LoanStatus;
  portfolioStatus: PortfolioStatus;
  disbursedAt: string;
  maturityDate: string;
}

/** Detalle de cuota definitiva */
export interface InstallmentSummary {
  id: string;
  sequenceNumber: number;
  dueDate: string;
  principalDue: string;
  interestDue: string;
  moraDue: string;
  totalDue: string;
  amountPaid: string;
  status: InstallmentStatus;
}

/** Resumen de reporte de comprobante de pago */
export interface PaymentSubmissionSummary {
  id: string;
  loanId: string;
  declaredAmount: string;
  declaredPaymentDate: string;
  channel: string;
  status: PaymentSubmissionStatus;
  reviewNotes?: string | null;
  submittedAt: string;
}

/** Formato unificado de error de la API REST */
export interface ApiErrorResponse {
  statusCode: number;
  errorCode?: string;
  error: string;
  message: string | string[];
  correlationId?: string;
  timestamp: string;
  path: string;
}

/** Contenedor estándar para listados paginados server-side */
export interface PaginatedResult<T> {
  data: T[];
  meta: {
    totalItems: number;
    itemCount: number;
    itemsPerPage: number;
    totalPages: number;
    currentPage: number;
  };
}
