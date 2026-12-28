/**
 * Shape of the live user document attached to `req.user` after `verifyToken`.
 * Values come straight from the shared MongoDB `user` collection (Better Auth).
 */
export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: string;
  status: string;
  bloodGroup: string;
  district: string;
  upazila: string;
  avatar: string;
  lastDonationDate: string;
  isAvailable: boolean;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}
