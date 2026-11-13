export interface ConjuntoMembership {
  id: number;
  nombre: string;
  codigo: string;
  rol: string;
  roles: string[];
}

export interface AuthenticatedUser {
  userId: string;
  username: string;
  email: string;
  photoUrl?: string;
  roles: string[];
  activeConjunto?: ConjuntoMembership | null;
  conjuntos?: ConjuntoMembership[];
}
