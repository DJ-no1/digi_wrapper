import mongoose from "mongoose";

import env from "./config.js";

const ACTIVE_SESSION_STATUSES = ["requested", "provisioning", "ready", "expiring"];

const counterSchema = new mongoose.Schema(
    {
        _id: { type: String, required: true },
        seq: { type: Number, default: 0 }
    },
    { versionKey: false }
);

const userSchema = new mongoose.Schema(
    {
        id: { type: String, required: true, unique: true },
        name: { type: String, required: true, trim: true },
        email: { type: String, required: true, unique: true, lowercase: true, trim: true },
        password_hash: { type: String, required: true },
        role: {
            type: String,
            enum: ["customer", "seller", "admin", "support"],
            default: "customer"
        },
        is_verified: { type: Boolean, default: false },
        verification_token_hash: { type: String, default: null },
        refresh_token_hash: { type: String, default: null },
        reset_password_token_hash: { type: String, default: null },
        reset_password_expires_at: { type: String, default: null }
    },
    {
        timestamps: { createdAt: "created_at", updatedAt: "updated_at" },
        versionKey: false
    }
);

const vpsSessionSchema = new mongoose.Schema(
    {
        id: { type: Number, required: true, unique: true },
        user_id: { type: String, required: true, index: true },
        status: {
            type: String,
            enum: ["requested", "provisioning", "ready", "expiring", "destroyed", "failed"],
            default: "requested",
            index: true
        },
        droplet_id: { type: String, default: null },
        droplet_ip: { type: String, default: null },
        region: { type: String, required: true },
        size: { type: String, required: true },
        image: { type: String, required: true },
        created_at: { type: String, required: true },
        expires_at: { type: String, required: true, index: true },
        destroyed_at: { type: String, default: null },
        error_message: { type: String, default: null }
    },
    { versionKey: false }
);

const auditEventSchema = new mongoose.Schema(
    {
        id: { type: Number, required: true, unique: true },
        session_id: { type: Number, default: null },
        user_id: { type: String, required: true },
        event_type: { type: String, required: true },
        metadata: { type: mongoose.Schema.Types.Mixed, default: null },
        created_at: { type: String, required: true }
    },
    { versionKey: false }
);

const Counter = mongoose.models.Counter || mongoose.model("Counter", counterSchema);
const User = mongoose.models.User || mongoose.model("User", userSchema);
const VpsSession = mongoose.models.VpsSession || mongoose.model("VpsSession", vpsSessionSchema);
const AuditEvent = mongoose.models.AuditEvent || mongoose.model("AuditEvent", auditEventSchema);

function nowIso() {
    return new Date().toISOString();
}

function toPlain(document) {
    return document ? document.toObject() : null;
}

async function nextSequence(key) {
    const counter = await Counter.findOneAndUpdate(
        { _id: key },
        { $inc: { seq: 1 } },
        { new: true, upsert: true }
    );
    return counter.seq;
}

async function initDb() {
    if (mongoose.connection.readyState === 1) {
        return;
    }

    await mongoose.connect(env.MONGODB_URI, {
        dbName: env.MONGODB_DB
    });
    await Promise.all([
        User.syncIndexes(),
        VpsSession.syncIndexes(),
        AuditEvent.syncIndexes(),
        Counter.syncIndexes()
    ]);
}

async function findUserById(userId) {
    const user = await User.findOne({ id: String(userId) });
    return toPlain(user);
}

async function findUserByEmail(email) {
    const normalizedEmail = String(email).trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail });
    return toPlain(user);
}

async function findUserByVerificationTokenHash(tokenHash) {
    const user = await User.findOne({ verification_token_hash: tokenHash });
    return toPlain(user);
}

async function findUserByResetPasswordTokenHash(tokenHash) {
    const user = await User.findOne({ reset_password_token_hash: tokenHash });
    return toPlain(user);
}

async function createUser({ name, email, passwordHash, role, verificationTokenHash }) {
    const user = await User.create({
        id: String(await nextSequence("users")),
        name: String(name).trim(),
        email: String(email).trim().toLowerCase(),
        password_hash: passwordHash,
        role: role || "customer",
        is_verified: false,
        verification_token_hash: verificationTokenHash || null
    });
    return toPlain(user);
}

async function updateUser(userId, patch) {
    const user = await User.findOneAndUpdate({ id: String(userId) }, patch, {
        new: true
    });
    return toPlain(user);
}

async function setUserVerified(userId, isVerified = true) {
    return updateUser(userId, {
        is_verified: Boolean(isVerified),
        verification_token_hash: null
    });
}

async function setUserRefreshTokenHash(userId, refreshTokenHash) {
    return updateUser(userId, { refresh_token_hash: refreshTokenHash || null });
}

async function clearUserRefreshTokenHash(userId) {
    return updateUser(userId, { refresh_token_hash: null });
}

async function setUserResetPassword(userId, { resetPasswordTokenHash, resetPasswordExpiresAt }) {
    return updateUser(userId, {
        reset_password_token_hash: resetPasswordTokenHash || null,
        reset_password_expires_at: resetPasswordExpiresAt || null
    });
}

async function setUserPassword(userId, passwordHash) {
    return updateUser(userId, { password_hash: passwordHash });
}

async function getActiveSessionByUser(userId) {
    const session = await VpsSession.findOne({
        user_id: String(userId),
        status: { $in: ACTIVE_SESSION_STATUSES }
    }).sort({ id: -1 });
    return toPlain(session);
}

async function listUserSessions(userId) {
    const sessions = await VpsSession.find({
        user_id: String(userId)
    }).sort({ id: -1 });
    return sessions.map(toPlain);
}

async function createSession({ userId, region, size, image, expiresAt }) {
    const session = await VpsSession.create({
        id: await nextSequence("vps_sessions"),
        user_id: String(userId),
        status: "requested",
        droplet_id: null,
        droplet_ip: null,
        region,
        size,
        image,
        created_at: nowIso(),
        expires_at: expiresAt,
        destroyed_at: null,
        error_message: null
    });
    return toPlain(session);
}

async function updateSession(sessionId, patch) {
    const allowed = ["status", "droplet_id", "droplet_ip", "destroyed_at", "error_message"];
    const safePatch = Object.fromEntries(
        Object.entries(patch).filter(([key, value]) => allowed.includes(key) && value !== undefined)
    );

    const session = await VpsSession.findOneAndUpdate({ id: Number(sessionId) }, safePatch, {
        new: true
    });
    return toPlain(session);
}

async function getSessionById(sessionId) {
    const session = await VpsSession.findOne({ id: Number(sessionId) });
    return toPlain(session);
}

async function listExpiredActiveSessions(now = nowIso()) {
    const sessions = await VpsSession.find({
        status: { $in: ACTIVE_SESSION_STATUSES },
        expires_at: { $lte: now }
    });
    return sessions.map((session) => session.toObject());
}

async function addAuditEvent({ sessionId, userId, eventType, metadata }) {
    await AuditEvent.create({
        id: await nextSequence("audit_events"),
        session_id: sessionId ?? null,
        user_id: String(userId),
        event_type: eventType,
        metadata: metadata || null,
        created_at: nowIso()
    });
}

async function deleteAuditEventsBySessionId(sessionId) {
    const sid = Number(sessionId);
    await AuditEvent.deleteMany({ session_id: sid });
}

async function deleteSessionById(sessionId) {
    const doc = await VpsSession.findOneAndDelete({ id: Number(sessionId) });
    return toPlain(doc);
}

export {
    initDb,
    findUserById,
    findUserByEmail,
    findUserByVerificationTokenHash,
    findUserByResetPasswordTokenHash,
    createUser,
    setUserVerified,
    setUserRefreshTokenHash,
    clearUserRefreshTokenHash,
    setUserResetPassword,
    setUserPassword,
    getActiveSessionByUser,
    listUserSessions,
    createSession,
    updateSession,
    getSessionById,
    listExpiredActiveSessions,
    addAuditEvent,
    deleteAuditEventsBySessionId,
    deleteSessionById
};
