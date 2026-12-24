const jwt = require('jsonwebtoken');

const GUEST_ROLE = 'guest';

const { getJwtSecret } = require('../config/security');
const User = require('../models/User');

const getSecret = () => getJwtSecret();

const extractToken = (req) => {
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
        return req.headers.authorization.split(' ')[1];
    }
    if (req.cookies && req.cookies.token) {
        return req.cookies.token;
    }
    return null;
};

const authenticate = (allowGuest) => async (req, res, next) => {
    try {
        const token = extractToken(req);

        if (!token) {
            return res.status(401).json({ message: 'Access denied. No token provided.' });
        }

        const decoded = jwt.verify(token, getSecret());

        if (decoded.role === GUEST_ROLE && !allowGuest) {
            return res.status(403).json({
                success: false,
                code: 'GUEST_NOT_ALLOWED',
                message: 'Sign in required.'
            });
        }

        req.user = decoded;
        next();
    } catch (error) {
        res.status(401).json({ message: 'Invalid token.' });
    }
};

const verifyToken = authenticate(false);

const verifyTokenOrGuest = authenticate(true);

const isAdmin = async (req, res, next) => {
    if (!req.user || req.user.role !== 'admin') {
        return res.status(403).json({ message: 'Access denied. Admin role required.' });
    }
    try {
        const adminUser = await User.findById(req.user.id).select('role isActive adminRole').lean();
        if (!adminUser || adminUser.role !== 'admin' || adminUser.isActive === false) {
            return res.status(403).json({ message: 'Access denied. Admin account is not active.' });
        }
        req.admin = { id: String(adminUser._id), adminRole: adminUser.adminRole || 'super_admin' };
        return next();
    } catch (error) {
        if (error.name === 'CastError') {
            return res.status(403).json({ message: 'Access denied. Admin account is not active.' });
        }
        return res.status(500).json({ message: 'Could not verify admin access.' });
    }
};

const requireAdminRole = (...allowed) => (req, res, next) => {
    const current = req.admin && req.admin.adminRole;
    if (current === 'super_admin' || allowed.includes(current)) return next();
    return res.status(403).json({ message: 'Access denied. Your admin role does not allow this action.' });
};

const isPartner = (req, res, next) => {
    if (req.user && req.user.role === 'partner') {
        next();
    } else {
        res.status(403).json({ message: 'Access denied. Partner role required.' });
    }
};

const isUser = (req, res, next) => {
    if (req.user && req.user.role === 'user') {
        next();
    } else {
        res.status(403).json({ message: 'Access denied. User role required.' });
    }
};

const isUserOrGuest = (req, res, next) => {
    if (req.user && (req.user.role === 'user' || req.user.role === GUEST_ROLE)) {
        next();
    } else {
        res.status(403).json({ message: 'Access denied. User role required.' });
    }
};

const isPandit = (req, res, next) => {
    if (req.user && req.user.role === 'pandit') {
        next();
    } else {
        res.status(403).json({ message: 'Access denied. Pandit role required.' });
    }
};

module.exports = {
    verifyToken,
    verifyTokenOrGuest,
    isAdmin,
    requireAdminRole,
    isPartner,
    isUser,
    isUserOrGuest,
    isPandit,
    GUEST_ROLE
};
