import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { IAuthResponse, IUser, IUserLogin, IUserRegistration, TravelMode } from '@packleader/shared';
import { env } from '../config/environment';
import { User } from '../models/User';
import { AppError } from '../middleware/error-handler';
import { IJwtPayload } from '../middleware/auth';

/**
 * Generate a JWT token for the user.
 */
export function generateToken(payload: IJwtPayload): string {
  return jwt.sign(payload, env.jwtSecret, {
    expiresIn: env.jwtExpiry as any,
  });
}

export class AuthService {
  /**
   * Register a new user and return an auth response.
   */
  async register(data: IUserRegistration): Promise<IAuthResponse> {
    const existingUser = await User.findOne({ email: data.email.toLowerCase().trim() });
    if (existingUser) {
      throw new AppError('An account with this email address already exists', 409);
    }

    const saltRounds = 10;
    const passwordHash = await bcrypt.hash(data.password, saltRounds);

    const sanitizedContacts = Array.isArray(data.emergencyContacts)
      ? data.emergencyContacts
          .filter((c) => c && c.name?.trim() && c.phone?.trim())
          .slice(0, 5)
          .map((c) => ({
            name: c.name.trim(),
            phone: c.phone.trim(),
            relationship: (c.relationship || 'Emergency Contact').trim(),
          }))
      : [];

    const user = await User.create({
      name: data.name.trim(),
      email: data.email.toLowerCase().trim(),
      passwordHash,
      preferredTravelMode: data.preferredTravelMode || TravelMode.ROAD_TRIP,
      emergencyContacts: sanitizedContacts,
    });

    const token = generateToken({
      id: user._id.toString(),
      email: user.email,
      name: user.name,
    });

    return {
      user: user.toUserResponse(),
      token,
    };
  }

  /**
   * Authenticate a user with email and password.
   */
  async login(credentials: IUserLogin): Promise<IAuthResponse> {
    const normalizedEmail = credentials.email.toLowerCase().trim();
    const user = await User.findByEmailWithPassword(normalizedEmail);
    if (!user) {
      throw new AppError('Invalid email or password', 401);
    }

    const isMatch = await user.comparePassword(credentials.password);
    if (!isMatch) {
      throw new AppError('Invalid email or password', 401);
    }

    const token = generateToken({
      id: user._id.toString(),
      email: user.email,
      name: user.name,
    });

    return {
      user: user.toUserResponse(),
      token,
    };
  }

  /**
   * Verify a Google ID token and find or create the matching user account in MongoDB.
   * Ensures returning Google accounts always retrieve all saved trips, expenses & profile data.
   */
  async loginWithGoogle(credential: string): Promise<IAuthResponse> {
    if (!credential || typeof credential !== 'string') {
      throw new AppError('Google ID token is required', 400);
    }

    let tokenData: any;
    try {
      const resp = await fetch(
        `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`
      );
      if (!resp.ok) {
        throw new AppError('Invalid or expired Google credential', 401);
      }
      tokenData = await resp.json();
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw new AppError('Could not verify Google credential', 401);
    }

    if (env.googleClientId && tokenData.aud !== env.googleClientId) {
      throw new AppError('Google token audience mismatch', 401);
    }

    if (!tokenData.email || tokenData.email_verified !== 'true') {
      throw new AppError('Google account email is not verified', 401);
    }

    const normalizedEmail = String(tokenData.email).toLowerCase().trim();
    let user = await User.findOne({ email: normalizedEmail });

    if (!user) {
      const randomSecret = Math.random().toString(36).slice(2) + Date.now().toString(36);
      const passwordHash = await bcrypt.hash(randomSecret, 10);
      user = await User.create({
        name: String(tokenData.name || normalizedEmail.split('@')[0]).trim(),
        email: normalizedEmail,
        passwordHash,
        profileImage: typeof tokenData.picture === 'string' ? tokenData.picture : '',
        preferredTravelMode: TravelMode.ROAD_TRIP,
        emergencyContacts: [],
      });
    } else if (!user.profileImage && typeof tokenData.picture === 'string') {
      user.profileImage = tokenData.picture;
      await user.save();
    }

    const token = generateToken({
      id: user._id.toString(),
      email: user.email,
      name: user.name,
    });

    return {
      user: user.toUserResponse(),
      token,
    };
  }

  /**
   * Retrieve the user profile by ID.
   */
  async getCurrentUser(userId: string): Promise<IUser> {
    const user = await User.findById(userId);
    if (!user) {
      throw new AppError('User not found', 404);
    }

    return user.toUserResponse();
  }
}

export const authService = new AuthService();
