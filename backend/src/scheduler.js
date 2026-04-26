import { listExpiredActiveSessions } from "./db.js";

function startTtlScheduler(vpsService) {
    const timer = setInterval(async () => {
        const expired = await listExpiredActiveSessions();
        for (const session of expired) {
            try {
                await vpsService.destroyVps({ sessionId: session.id, initiatedBy: "ttl" });
            } catch (error) {
                console.error("Failed to destroy expired session", session.id, error.message);
            }
        }
    }, 30_000);

    return () => clearInterval(timer);
}

export { startTtlScheduler };
