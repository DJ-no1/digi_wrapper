import {
    addAuditEvent,
    createSession,
    deleteAuditEventsBySessionId,
    deleteSessionById,
    getActiveSessionByUser,
    getSessionById,
    updateSession,
    listUserSessions
} from "./db.js";

const ENFORCED_REGION = "blr1";
const ENFORCED_MIN_SIZE = "s-1vcpu-1gb";

function getPublicIp(droplet) {
    const v4 = droplet?.networks?.v4 || [];
    const pub = v4.find((n) => n.type === "public");
    return pub?.ip_address || null;
}

function makeVpsService({ env, doClient }) {
    async function requestVps(userId) {
        const active = await getActiveSessionByUser(userId);
        if (active) {
            throw new Error("User already has an active GPU instance");
        }

        const region = ENFORCED_REGION;
        const size = ENFORCED_MIN_SIZE;

        const expiresAt = new Date(Date.now() + env.VPS_TTL_MINUTES * 60_000).toISOString();
        let session = await createSession({
            userId,
            region,
            size,
            image: env.DO_IMAGE,
            expiresAt
        });

        await addAuditEvent({
            sessionId: session.id,
            userId,
            eventType: "session.requested",
            metadata: { expiresAt }
        });

        try {
            session = await updateSession(session.id, { status: "provisioning" });
            await addAuditEvent({
                sessionId: session.id,
                userId,
                eventType: "droplet.provisioning"
            });

            const dropletName = `dw-${userId}-${session.id}`.replace(/[^a-zA-Z0-9-]/g, "-").slice(0, 58);
            const droplet = await doClient.createDroplet({
                name: dropletName,
                region,
                size,
                image: env.DO_IMAGE,
                sshKeys: env.DO_SSH_KEYS,
                tags: ["digi-wrapper", `session-${session.id}`]
            });

            const dropletId = String(droplet.id);
            const detailed = await doClient.getDroplet(dropletId);
            const dropletIp = getPublicIp(detailed);

            session = await updateSession(session.id, {
                status: "ready",
                droplet_id: dropletId,
                droplet_ip: dropletIp
            });

            await addAuditEvent({
                sessionId: session.id,
                userId,
                eventType: "droplet.ready",
                metadata: { dropletId, dropletIp }
            });

            return session;
        } catch (error) {
            session = await updateSession(session.id, {
                status: "failed",
                error_message: error.message
            });
            await addAuditEvent({
                sessionId: session.id,
                userId,
                eventType: "session.failed",
                metadata: { reason: error.message }
            });
            throw error;
        }
    }

    async function destroyVps({ sessionId }) {
        const session = await getSessionById(sessionId);
        if (!session) {
            throw new Error("Session not found");
        }

        await updateSession(sessionId, { status: "expiring" });

        if (session.droplet_id) {
            await doClient.deleteDroplet(session.droplet_id);
        }

        await deleteAuditEventsBySessionId(sessionId);
        const removed = await deleteSessionById(sessionId);
        if (!removed) {
            throw new Error("Session not found");
        }

        return { deleted: true, id: sessionId };
    }

    async function getSession(sessionId) {
        return getSessionById(sessionId);
    }

    async function getActiveSession(userId) {
        return getActiveSessionByUser(userId);
    }

    async function listUserSessionsService(userId) {
        return listUserSessions(userId);
    }

    return { requestVps, destroyVps, getSession, getActiveSession, listUserSessions: listUserSessionsService };
}

export { makeVpsService };
