import bcrypt from "bcryptjs";
import crypto from "node:crypto";

import ApiError from "../../common/utils/api-error.js";
import {
    generateAccessToken,
    generateRefreshToken,
    generateResetToken,
    verifyRefreshToken
} from "../../common/utils/jwt.utils.js";
import {
    sendVerificationEmail,
    sendResetPasswordEmail
} from "../../common/config/email.js";
import {
    clearUserRefreshTokenHash,
    createUser,
    findUserByEmail,
    findUserById,
    findUserByResetPasswordTokenHash,
    findUserByVerificationTokenHash,
    setUserPassword,
    setUserRefreshTokenHash,
    setUserResetPassword,
    setUserVerified
} from "../../db.js";

const hashToken = (token) => crypto.createHash("sha256").update(token).digest("hex");

const sanitizeUser = (user) => {
    if (!user) return null;
    const {
        password_hash,
        verification_token_hash,
        refresh_token_hash,
        reset_password_token_hash,
        reset_password_expires_at,
        ...safeUser
    } = user;
    return safeUser;
};

const register = async ({ name, email, password, role }) => {
    const existing = await findUserByEmail(email);
    if (existing) {
        throw ApiError.conflict("Email already registered");
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const { rawToken, hashedToken } = generateResetToken();

    const user = await createUser({
        name,
        email,
        passwordHash,
        role,
        verificationTokenHash: hashedToken
    });

    // Send verification email via Resend
    try {
        await sendVerificationEmail(email, rawToken);
    } catch (err) {
        console.error("Failed to send verification email:", err.message);
        // Don't fail registration if email fails — user can request resend later
    }

    return {
        user: sanitizeUser(user),
        verificationToken: rawToken
    };
};

const login = async ({ email, password }) => {
    const user = await findUserByEmail(email);
    if (!user) {
        throw ApiError.unauthorized("Invalid email or password");
    }

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
        throw ApiError.unauthorized("Invalid email or password");
    }

    if (!user.is_verified) {
        throw ApiError.forbidden("Please verify your email before logging in");
    }

    const accessToken = generateAccessToken({ id: user.id, role: user.role });
    const refreshToken = generateRefreshToken({ id: user.id });

    await setUserRefreshTokenHash(user.id, hashToken(refreshToken));

    return {
        user: sanitizeUser(await findUserById(user.id)),
        accessToken,
        refreshToken
    };
};

const refresh = async (token) => {
    if (!token) {
        throw ApiError.unauthorized("Refresh token missing");
    }

    let decoded;
    try {
        decoded = verifyRefreshToken(token);
    } catch {
        throw ApiError.unauthorized("Invalid refresh token");
    }

    const user = await findUserById(decoded.id);
    if (!user) {
        throw ApiError.unauthorized("User no longer exists");
    }

    if (!user.refresh_token_hash || user.refresh_token_hash !== hashToken(token)) {
        throw ApiError.unauthorized("Invalid refresh token");
    }

    const accessToken = generateAccessToken({ id: user.id, role: user.role });
    return { accessToken };
};

const logout = async (userId) => {
    await clearUserRefreshTokenHash(userId);
};

const verifyEmail = async (token) => {
    const trimmed = String(token || "").trim();
    if (!trimmed) {
        throw ApiError.badRequest("Invalid or expired verification token");
    }

    const user = await findUserByVerificationTokenHash(hashToken(trimmed));
    if (!user) {
        throw ApiError.badRequest("Invalid or expired verification token");
    }

    await setUserVerified(user.id, true);
    return sanitizeUser(await findUserById(user.id));
};

const forgotPassword = async (email) => {
    const user = await findUserByEmail(email);
    if (!user) {
        throw ApiError.notFound("No account with that email");
    }

    // Send reset password email via Resend
    try {
        await sendResetPasswordEmail(email, rawToken);
    } catch (err) {
        console.error("Failed to send reset password email:", err.message);
        // Don't fail the request if email fails — provide feedback to UI
    }

    const { rawToken, hashedToken } = generateResetToken();
    const expiresAtIso = new Date(Date.now() + 15 * 60 * 1000).toISOString();

    await setUserResetPassword(user.id, {
        resetPasswordTokenHash: hashedToken,
        resetPasswordExpiresAt: expiresAtIso
    });

    return { resetToken: rawToken, expiresAt: expiresAtIso };
};

const resetPassword = async (token, newPassword) => {
    const user = await findUserByResetPasswordTokenHash(hashToken(token));
    if (!user) {
        throw ApiError.badRequest("Invalid or expired reset token");
    }

    const expiresAt = user.reset_password_expires_at
        ? new Date(user.reset_password_expires_at).getTime()
        : 0;

    if (!expiresAt || expiresAt <= Date.now()) {
        throw ApiError.badRequest("Invalid or expired reset token");
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await setUserPassword(user.id, passwordHash);
    await setUserResetPassword(user.id, {
        resetPasswordTokenHash: null,
        resetPasswordExpiresAt: null
    });
};

const getMe = async (userId) => {
    const user = await findUserById(userId);
    if (!user) {
        throw ApiError.notFound("User not found");
    }
    return sanitizeUser(user);
};

export {
    register,
    login,
    refresh,
    logout,
    verifyEmail,
    forgotPassword,
    resetPassword,
    getMe
};
