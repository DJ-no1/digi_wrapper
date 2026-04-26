import crypto from "node:crypto";

class DoClient {
    constructor({ token, mock = false }) {
        this.token = token;
        this.mock = mock;
    }

    async createDroplet({ name, region, size, image, sshKeys = [], tags = [] }) {
        if (this.mock) {
            const id = `mock-${crypto.randomUUID().slice(0, 8)}`;
            return {
                id,
                name,
                status: "active",
                networks: {
                    v4: [{ ip_address: "203.0.113.10", type: "public" }]
                }
            };
        }

        const basePayload = {
            name,
            region,
            size,
            image,
            ssh_keys: sshKeys
        };
        const payloadWithTags = tags.length > 0 ? { ...basePayload, tags } : basePayload;

        let response = await fetch("https://api.digitalocean.com/v2/droplets", {
            method: "POST",
            headers: {
                Authorization: `Bearer ${this.token}`,
                "Content-Type": "application/json"
            },
            body: JSON.stringify(payloadWithTags)
        });

        if (!response.ok) {
            const body = await response.text();
            const missingTagPermission =
                response.status === 403 &&
                tags.length > 0 &&
                body.includes("tag:create");

            if (missingTagPermission) {
                console.warn("DO token lacks tag:create permission. Retrying droplet creation without tags.");
                response = await fetch("https://api.digitalocean.com/v2/droplets", {
                    method: "POST",
                    headers: {
                        Authorization: `Bearer ${this.token}`,
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify(basePayload)
                });
            } else {
                throw new Error(`DO create droplet failed: ${response.status} ${body}`);
            }
        }

        if (!response.ok) {
            const body = await response.text();
            throw new Error(`DO create droplet failed: ${response.status} ${body}`);
        }

        const data = await response.json();
        return data.droplet;
    }

    async getDroplet(dropletId) {
        if (this.mock) {
            return {
                id: dropletId,
                status: "active",
                networks: {
                    v4: [{ ip_address: "203.0.113.10", type: "public" }]
                }
            };
        }

        const response = await fetch(`https://api.digitalocean.com/v2/droplets/${dropletId}`, {
            headers: { Authorization: `Bearer ${this.token}` }
        });

        if (!response.ok) {
            const body = await response.text();
            throw new Error(`DO get droplet failed: ${response.status} ${body}`);
        }

        const data = await response.json();
        return data.droplet;
    }

    async deleteDroplet(dropletId) {
        if (this.mock) {
            return;
        }

        const response = await fetch(`https://api.digitalocean.com/v2/droplets/${dropletId}`, {
            method: "DELETE",
            headers: { Authorization: `Bearer ${this.token}` }
        });

        if (!response.ok && response.status !== 404) {
            const body = await response.text();
            throw new Error(`DO delete droplet failed: ${response.status} ${body}`);
        }
    }
}

export { DoClient };
