import { z } from 'zod';
import { DocumentType, PaymentFrequency, PayoutDestinationType } from '../enums/index.js';

/** Formato estándar de UUID v4 */
export const uuidSchema = z.string().uuid('Identificador UUID inválido');

/** Teléfono celular colombiano (formato +573XXXXXXXXX o 3XXXXXXXXX) */
export const colombianPhoneSchema = z
  .string()
  .trim()
  .regex(/^(\+57)?3\d{9}$/, 'Número celular colombiano inválido');

/** Parámetros de paginación estándar para bandejas server-side */
export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

/** Validación de entrada de perfil KYC básico (RF-002) */
export const userProfileInputSchema = z.object({
  firstName: z.string().trim().min(2).max(100),
  lastName: z.string().trim().min(2).max(100),
  documentType: z.nativeEnum(DocumentType),
  documentNumber: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9]{5,20}$/, 'Número de documento inválido'),
  documentIssueDate: z.string().date().optional(),
  address: z.string().trim().min(5).max(300),
  city: z.string().trim().min(2).max(100),
  department: z.string().trim().min(2).max(100),
});

/** Validación de entrada de destino de desembolso (RF-004) */
export const payoutDestinationInputSchema = z.object({
  destinationType: z.nativeEnum(PayoutDestinationType),
  institutionName: z.string().trim().min(2).max(100),
  holderName: z.string().trim().min(3).max(200),
  accountIdentifier: z.string().trim().min(4).max(60),
});

/** Validación de entrada para simular préstamo (RF-006) */
export const loanSimulationRequestSchema = z.object({
  principalAmount: z.number().positive('El capital debe ser mayor a 0'),
  frequency: z.nativeEnum(PaymentFrequency),
  termCount: z.number().int().min(1).max(120),
});

export type PaginationQueryInput = z.infer<typeof paginationQuerySchema>;
export type UserProfileInput = z.infer<typeof userProfileInputSchema>;
export type PayoutDestinationInput = z.infer<typeof payoutDestinationInputSchema>;
export type LoanSimulationRequestInput = z.infer<typeof loanSimulationRequestSchema>;
