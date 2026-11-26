import { SignJWT, jwtVerify } from 'jose';

export interface AccessTokenClaims {
  sub: string; // user id
  tid: string; // tenant id the session is scoped to
}

const TTL_SECONDS = 60 * 60 * 8;

export async function signAccessToken(claims: AccessTokenClaims, secret: string): Promise<string> {
  return new SignJWT({ tid: claims.tid })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(claims.sub)
    .setIssuedAt()
    .setExpirationTime(`${TTL_SECONDS}s`)
    .sign(new TextEncoder().encode(secret));
}

export async function verifyAccessToken(token: string, secret: string): Promise<AccessTokenClaims> {
  const { payload } = await jwtVerify(token, new TextEncoder().encode(secret), {
    algorithms: ['HS256'],
  });
  if (typeof payload.sub !== 'string' || typeof payload.tid !== 'string') {
    throw new Error('malformed token');
  }
  return { sub: payload.sub, tid: payload.tid };
}
