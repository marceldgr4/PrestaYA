import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';

export interface ContractSnapshot {
  contractNumber: string;
  templateVersion: string;
  borrowerName: string;
  documentMasked: string;
  requestedAmountCop: string;
  termCount: number;
  frequency: string;
  effectiveAnnualRate: string;
  installmentAmountCop: string;
  totalInterestCop: string;
  totalPayableCop: string;
  generatedAt: string;
}
@Injectable()
export class ContractPdfService {
  generate(snapshot: ContractSnapshot): { buffer: Buffer; sha256: string } {
    const lines = [
      `PrestaYA- Co trato de mutuo acuerdo y pagare(${snapshot.templateVersion}`,
      `Numero de contrato: ${snapshot.contractNumber}`,
      `Fecha generacion: ${snapshot.generatedAt}`,
      `Prestatario:${snapshot.borrowerName}(${snapshot.documentMasked})`,
      `Monto aprobado: COP ${snapshot.requestedAmountCop}`,
      `Plazo: ${snapshot.termCount} cuotas (${snapshot.frequency})`,
      `Tasa EA: ${snapshot.effectiveAnnualRate}`,
      `Valor cuota estimada: COP ${snapshot.installmentAmountCop}`,
      `Total intereses: COP ${snapshot.totalInterestCop}`,
      `Total a pagar: COP ${snapshot.totalPayableCop}`,
    ];

    const escaped = lines
      .map((line, i) => `BT /F1 11 Tf 50 ${760 - i * 18} Td (${this.escapePdfText(line)}) Tj ET`)
      .join('\n');

    const pdfContent = [
      '%PDF-1.4',
      '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
      '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
      '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj',
      `4 0 obj << /Length ${Buffer.byteLength(escaped, 'utf8')} >> stream\n${escaped}\nendstream endobj`,
      '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
      'trailer << /Root 1 0 R >>',
      '%%EOF',
    ].join('\n');

    const buffer = Buffer.from(pdfContent, 'utf8');
    const sha256 = createHash('sha256').update(buffer).digest('hex');
    return { buffer, sha256 };
  }

  private escapePdfText(text: string): string {
    return text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  }
}
