export interface JwtPayload {
  sub: string;
  username: string;
  tokenVersion: number;
  typ: 'access';
  conjuntoId?: number;
  activeRole?: string;
}
