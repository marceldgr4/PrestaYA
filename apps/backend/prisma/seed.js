'use strict';
var __awaiter =
  (this && this.__awaiter) ||
  function (thisArg, _arguments, P, generator) {
    function adopt(value) {
      return value instanceof P
        ? value
        : new P(function (resolve) {
            resolve(value);
          });
    }
    return new (P || (P = Promise))(function (resolve, reject) {
      function fulfilled(value) {
        try {
          step(generator.next(value));
        } catch (e) {
          reject(e);
        }
      }
      function rejected(value) {
        try {
          step(generator['throw'](value));
        } catch (e) {
          reject(e);
        }
      }
      function step(result) {
        result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected);
      }
      step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
  };
var __generator =
  (this && this.__generator) ||
  function (thisArg, body) {
    var _ = {
        label: 0,
        sent: function () {
          if (t[0] & 1) throw t[1];
          return t[1];
        },
        trys: [],
        ops: [],
      },
      f,
      y,
      t,
      g = Object.create((typeof Iterator === 'function' ? Iterator : Object).prototype);
    return (
      (g.next = verb(0)),
      (g['throw'] = verb(1)),
      (g['return'] = verb(2)),
      typeof Symbol === 'function' &&
        (g[Symbol.iterator] = function () {
          return this;
        }),
      g
    );
    function verb(n) {
      return function (v) {
        return step([n, v]);
      };
    }
    function step(op) {
      if (f) throw new TypeError('Generator is already executing.');
      while ((g && ((g = 0), op[0] && (_ = 0)), _))
        try {
          if (
            ((f = 1),
            y &&
              (t =
                op[0] & 2
                  ? y['return']
                  : op[0]
                    ? y['throw'] || ((t = y['return']) && t.call(y), 0)
                    : y.next) &&
              !(t = t.call(y, op[1])).done)
          )
            return t;
          if (((y = 0), t)) op = [op[0] & 2, t.value];
          switch (op[0]) {
            case 0:
            case 1:
              t = op;
              break;
            case 4:
              _.label++;
              return { value: op[1], done: false };
            case 5:
              _.label++;
              y = op[1];
              op = [0];
              continue;
            case 7:
              op = _.ops.pop();
              _.trys.pop();
              continue;
            default:
              if (
                !((t = _.trys), (t = t.length > 0 && t[t.length - 1])) &&
                (op[0] === 6 || op[0] === 2)
              ) {
                _ = 0;
                continue;
              }
              if (op[0] === 3 && (!t || (op[1] > t[0] && op[1] < t[3]))) {
                _.label = op[1];
                break;
              }
              if (op[0] === 6 && _.label < t[1]) {
                _.label = t[1];
                t = op;
                break;
              }
              if (t && _.label < t[2]) {
                _.label = t[2];
                _.ops.push(op);
                break;
              }
              if (t[2]) _.ops.pop();
              _.trys.pop();
              continue;
          }
          op = body.call(thisArg, _);
        } catch (e) {
          op = [6, e];
          y = 0;
        } finally {
          f = t = 0;
        }
      if (op[0] & 5) throw op[1];
      return { value: op[0] ? op[1] : void 0, done: true };
    }
  };
Object.defineProperty(exports, '__esModule', { value: true });
var client_1 = require('@prisma/client');
var dotenv_1 = require('dotenv');
var node_crypto_1 = require('node:crypto');
var node_path_1 = require('node:path');
(0, dotenv_1.config)({ path: (0, node_path_1.resolve)(__dirname, '../../../.env') });
var prisma = new client_1.PrismaClient();
function hashPasswordScrypt(plainPassword) {
  var salt = (0, node_crypto_1.randomBytes)(16).toString('hex');
  var derived = (0, node_crypto_1.scryptSync)(plainPassword, salt, 64).toString('hex');
  return 'scrypt$'.concat(salt, '$').concat(derived);
}
function encryptPiiValue(plainText, base64OrRawKey) {
  var key = (0, node_crypto_1.createHmac)('sha256', 'prestaya-key-derivation')
    .update(base64OrRawKey)
    .digest();
  var iv = (0, node_crypto_1.randomBytes)(12);
  var cipher = (0, node_crypto_1.createCipheriv)('aes-256-gcm', key, iv);
  var encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  var authTag = cipher.getAuthTag();
  return 'v1:'
    .concat(iv.toString('hex'), ':')
    .concat(authTag.toString('hex'), ':')
    .concat(encrypted.toString('hex'));
}
function hashPiiLookup(plainText, pepper) {
  return (0, node_crypto_1.createHmac)('sha256', pepper)
    .update(plainText.trim().toUpperCase())
    .digest('hex');
}
function main() {
  return __awaiter(this, void 0, void 0, function () {
    var piiKey, piiPepper, adminEmail, adminRawPassword, adminDocNumber, admin, referencePolicyId;
    return __generator(this, function (_a) {
      switch (_a.label) {
        case 0:
          piiKey = process.env.PII_ENCRYPTION_KEY;
          piiPepper = process.env.PII_HASH_PEPPER;
          if (!piiKey || !piiPepper) {
            throw new Error('Faltan PII_ENCRYPTION_KEY o PII_HASH_PEPPER en .env');
          }
          adminEmail = process.env.INITIAL_ADMIN_EMAIL || 'admin@prestaya.local';
          adminRawPassword = process.env.INITIAL_ADMIN_PASSWORD || 'AdminDev!2026#PrestaYA';
          adminDocNumber = '1000000001';
          return [
            4 /*yield*/,
            prisma.user.upsert({
              where: { email: adminEmail },
              update: {},
              create: {
                email: adminEmail,
                phone: '+573001234567',
                passwordHash: hashPasswordScrypt(adminRawPassword),
                role: client_1.UserRole.ADMINISTRADOR,
                accountStatus: client_1.AccountStatus.ACTIVO,
                profile: {
                  create: {
                    firstName: 'Administrador',
                    lastName: 'Principal',
                    documentType: client_1.DocumentType.CC,
                    documentNumberEncrypted: encryptPiiValue(adminDocNumber, piiKey),
                    documentNumberHash: hashPiiLookup(adminDocNumber, piiPepper),
                    documentMasked: 'CC ******0001',
                    address: 'Calle 100 # 15-20 Oficina 501',
                    city: 'Bogotá',
                    department: 'Cundinamarca',
                    kycVerifiedAt: new Date(),
                  },
                },
              },
            }),
          ];
        case 1:
          admin = _a.sent();
          referencePolicyId = '00000000-0000-0000-0000-000000000001';
          return [
            4 /*yield*/,
            prisma.ratePolicy.upsert({
              where: { id: referencePolicyId },
              update: {},
              create: {
                id: referencePolicyId,
                name: 'POLITICA_REFERENCIA_DEV_2026',
                frequency: client_1.PaymentFrequency.QUINCENAL,
                nominalPeriodRate: '0.009340',
                effectiveAnnualRate: '0.250000',
                legalUsuryCapEa: '0.283400',
                amortizationMethod: 'FRENCH_FIXED_FEE',
                graceDays: 0,
                isEnabledForProduction: false,
                effectiveFrom: new Date('2026-11-01T00:00:00Z'),
                legalSourceRef: 'Referencia DOC-PRESTAYA-01 (Pendiente validación jurídica)',
                approvedById: admin.id,
              },
            }),
          ];
        case 2:
          _a.sent();
          return [
            4 /*yield*/,
            prisma.auditLog.create({
              data: {
                actorId: admin.id,
                actorRole: client_1.UserRole.ADMINISTRADOR,
                action: 'SYSTEM_SEED_EXECUTED',
                entityType: 'rate_policies',
                entityId: referencePolicyId,
                afterState: {
                  policyName: 'POLITICA_REFERENCIA_DEV_2026',
                  isEnabledForProduction: false,
                },
                reason: 'Inicialización semilla de desarrollo',
                correlationId: (0, node_crypto_1.randomUUID)(),
              },
            }),
          ];
        case 3:
          _a.sent();
          console.log('Seed completado. Admin: '.concat(admin.email));
          return [2 /*return*/];
      }
    });
  });
}
main()
  .catch(function (error) {
    console.error('Error ejecutando seed:', error);
    process.exit(1);
  })
  .finally(function () {
    return __awaiter(void 0, void 0, void 0, function () {
      return __generator(this, function (_a) {
        switch (_a.label) {
          case 0:
            return [4 /*yield*/, prisma.$disconnect()];
          case 1:
            _a.sent();
            return [2 /*return*/];
        }
      });
    });
  });
