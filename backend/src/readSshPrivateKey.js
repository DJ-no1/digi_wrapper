import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

/**
 * Load the SSH private key the API uses to reach droplets, in this order:
 * 1) DO_SSH_PRIVATE_KEY (PEM, optional \n escapes)
 * 2) DO_SSH_PRIVATE_KEY_PATH
 * 3) First existing file: ~/.ssh/id_ed25519, id_rsa, id_ecdsa
 *
 * (3) matches common setups where the same key pair is in DO_SSH_KEYS and on disk,
 * so operators do not have to duplicate the path in env.
 *
 * @param {{ DO_SSH_PRIVATE_KEY?: string, DO_SSH_PRIVATE_KEY_PATH?: string }} env
 * @returns {{ key: string | null, source: "env" | "path" | "default_file" | null, filePath?: string }}
 */
function readSshPrivateKeyMeta(env) {
    if (env.DO_SSH_PRIVATE_KEY) {
        return {
            key: env.DO_SSH_PRIVATE_KEY.replace(/\\n/g, "\n"),
            source: "env"
        };
    }

    if (env.DO_SSH_PRIVATE_KEY_PATH) {
        const filePath = env.DO_SSH_PRIVATE_KEY_PATH;
        try {
            return {
                key: readFileSync(filePath, "utf8"),
                source: "path",
                filePath
            };
        } catch (error) {
            throw new Error(
                `DO_SSH_PRIVATE_KEY_PATH (${filePath}): ${error instanceof Error ? error.message : String(error)}`
            );
        }
    }

    const home = homedir();
    for (const name of ["id_ed25519", "id_rsa", "id_ecdsa"]) {
        const filePath = path.join(home, ".ssh", name);
        if (existsSync(filePath)) {
            try {
                return {
                    key: readFileSync(filePath, "utf8"),
                    source: "default_file",
                    filePath
                };
            } catch {
                // try next name
            }
        }
    }

    return { key: null, source: null };
}

export { readSshPrivateKeyMeta };
