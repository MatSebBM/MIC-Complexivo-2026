export type RoleType = 'ADMIN' | 'OPERADOR' | 'CLIENTE';

export interface UserProfile {
  userId: string;
  username: string;
  email: string;
  roles: RoleType[];
}

export interface LoginResponse {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
  user: UserProfile;
}

