export type RoleType =
  | 'ADMIN'
  | 'PRESIDENTE'
  | 'SECRETARIO'
  | 'TESORERO'
  | 'RESIDENTE'
  | 'OPERADOR'
  | 'CLIENTE';

export interface ConjuntoMembership {
  id: number;
  nombre: string;
  codigo: string;
  direccion?: string;
  roles?: RoleType[];
}

export interface UserProfile {
  userId: string;
  username: string;
  email: string;
  photoUrl?: string;
  roles: RoleType[];
  activeConjunto?: ConjuntoMembership | null;
  activeRole?: RoleType | null;
  conjuntos?: ConjuntoMembership[];
}

export interface LoginResponse {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
  user: UserProfile;
}
