import type { RoleType } from '../types/auth';

const roles = (...items: RoleType[]): RoleType[] => items;

export const moduleAccess = {
  dashboard: { roles: roles('ADMIN', 'PRESIDENTE', 'SECRETARIO', 'TESORERO', 'RESIDENTE', 'CLIENTE') },
  configuracion: {
    roles: roles('ADMIN', 'PRESIDENTE', 'SECRETARIO', 'TESORERO'),
    tabs: {
      general: roles('ADMIN', 'PRESIDENTE', 'SECRETARIO', 'TESORERO'),
      parameters: roles('ADMIN', 'PRESIDENTE', 'SECRETARIO', 'TESORERO'),
      versions: roles('ADMIN', 'PRESIDENTE', 'SECRETARIO', 'TESORERO'),
      appearance: roles('ADMIN', 'PRESIDENTE', 'SECRETARIO', 'TESORERO'),
    },
  },
  units: {
    roles: roles('ADMIN', 'PRESIDENTE', 'SECRETARIO'),
    tabs: {
      units: roles('ADMIN', 'PRESIDENTE', 'SECRETARIO'),
      create: roles('ADMIN'),
      people: roles('ADMIN', 'PRESIDENTE', 'SECRETARIO'),
      ownership: roles('ADMIN'),
    },
  },
  users: {
    roles: roles('ADMIN', 'PRESIDENTE', 'SECRETARIO'),
    tabs: { list: roles('ADMIN', 'PRESIDENTE', 'SECRETARIO') },
  },
  backups: {
    roles: roles('ADMIN'),
    tabs: { generate: roles('ADMIN'), verify: roles('ADMIN') },
  },
  finances: {
    roles: roles('ADMIN', 'PRESIDENTE', 'TESORERO'),
    tabs: { validations: roles('ADMIN', 'PRESIDENTE', 'TESORERO'), obligations: roles('ADMIN', 'PRESIDENTE', 'TESORERO'), expenses: roles('ADMIN', 'PRESIDENTE', 'TESORERO'), budget: roles('ADMIN', 'PRESIDENTE', 'TESORERO'), reports: roles('ADMIN', 'PRESIDENTE', 'TESORERO') },
  },
  propertyExtras: {
    roles: roles('ADMIN'),
    tabs: { extras: roles('ADMIN'), visits: roles('ADMIN') },
  },
  occupancies: {
    roles: roles('ADMIN', 'PRESIDENTE', 'SECRETARIO'),
    tabs: {
      records: roles('ADMIN', 'PRESIDENTE', 'SECRETARIO'),
      register: roles('ADMIN', 'SECRETARIO'),
    },
  },
  vehicles: {
    roles: roles('ADMIN', 'PRESIDENTE', 'SECRETARIO'),
    tabs: {
      records: roles('ADMIN', 'PRESIDENTE', 'SECRETARIO'),
      register: roles('ADMIN', 'SECRETARIO'),
    },
  },
  amenities: {
    roles: roles('ADMIN', 'PRESIDENTE', 'SECRETARIO', 'TESORERO', 'RESIDENTE', 'CLIENTE'),
  },
  maintenance: {
    roles: roles('ADMIN', 'PRESIDENTE', 'SECRETARIO', 'TESORERO'),
  },
  multas: {
    roles: roles('ADMIN', 'PRESIDENTE', 'SECRETARIO', 'TESORERO', 'RESIDENTE', 'CLIENTE'),
  },
  sugerencias: {
    roles: roles('ADMIN', 'PRESIDENTE', 'SECRETARIO', 'TESORERO', 'RESIDENTE', 'CLIENTE'),
  },
  asambleas: {
    roles: roles('ADMIN', 'PRESIDENTE', 'SECRETARIO', 'TESORERO', 'RESIDENTE', 'CLIENTE'),
  },
  directorio: {
    roles: roles('ADMIN', 'PRESIDENTE', 'SECRETARIO', 'TESORERO', 'RESIDENTE', 'CLIENTE'),
  },
  resident: {
    roles: roles('RESIDENTE', 'CLIENTE'),
    tabs: {
      homes: roles('RESIDENTE', 'CLIENTE'),
      statement: roles('RESIDENTE', 'CLIENTE'),
      occupancies: roles('RESIDENTE', 'CLIENTE'),
      vehicles: roles('RESIDENTE', 'CLIENTE'),
    },
  },
} as const;

export type ModuleKey = keyof typeof moduleAccess;

