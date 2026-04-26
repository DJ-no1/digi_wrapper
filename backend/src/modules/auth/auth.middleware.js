import env from "../../config.js";
import ApiError from "../../common/utils/api-error.js";
import { verifyAccessToken } from "../../common/utils/jwt.utils.js";
import { findUserById } from "../../db.js";

const authenticate = async (req, _res, next) => {
    let token;

    if (req.headers.authorization?.startsWith("Bearer ")) {
        token = req.headers.authorization.split(" ")[1];
    }

    if (token) {
        let decoded;
        try {
            decoded = verifyAccessToken(token);
        } catch {
            throw ApiError.unauthorized("Invalid access token");
        }

        const user = await findUserById(decoded.id);
        if (!user) {
            throw ApiError.unauthorized("User no longer exists");
        }

        req.user = {
            id: user.id,
            role: user.role,
            name: user.name,
            email: user.email
        };
        return next();
    }

    if (env.AUTH_ALLOW_LEGACY_HEADER) {
        const legacyUserId = req.header("x-user-id");
        if (legacyUserId) {
            const user = await findUserById(legacyUserId);
            req.user = {
                id: legacyUserId,
                role: user?.role || "customer",
                name: user?.name || null,
                email: user?.email || null
            };
            return next();
        }
    }

    throw ApiError.unauthorized("Not authenticated");
};

const authorize = (...roles) => {
    return (req, _res, next) => {
        if (!roles.includes(req.user.role)) {
            throw ApiError.forbidden("You do not have permission to perform this action");
        }
        next();
    };
};

export { authenticate, authorize };
