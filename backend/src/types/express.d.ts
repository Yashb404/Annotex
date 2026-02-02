import { User } from '../models/User';

declare global {
  namespace Express {
    interface Request {
      user?: User;
      userId?: string;
      file?: Multer.File;
      files?: Multer.File[];
    }
  }
}
